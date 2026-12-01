import { Booking, Cart, Payment, User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { randomId } from '../utils/crypto.js';
import { runInTransaction } from '../utils/transaction.js';
import { getGateway } from './gateway.js';
import { transition } from './stateMachine.js';

const PAID_FROM = { cart: 'pending_vendor', quote: 'confirmed' };
const PAYOUT_READY = ['confirmed', 'delivered', 'in_use', 'returned', 'disputed', 'completed'];

export function balanceDue(booking) {
  return Math.max(0, booking.amounts.total - (booking.payment?.paidAmount ?? 0));
}

export async function createOrderFor(user, bookings, { stage = 'full' } = {}) {
  const allocations = bookings.map((b) => ({
    bookingId: b._id,
    amount: stage === 'balance' ? balanceDue(b) : b.amounts.payNow || b.amounts.total,
  }));
  const amount = allocations.reduce((sum, a) => sum + a.amount, 0);
  if (amount <= 0) throw new AppError(409, 'NOTHING_TO_PAY', 'There is nothing left to pay');

  const gateway = getGateway();
  const order = await gateway.createOrder({
    amount,
    receipt: `${bookings[0].bookingNo}${stage === 'balance' ? '-B' : ''}`,
    notes: { bookings: bookings.map((b) => b.bookingNo).join(','), userId: String(user._id), stage },
  });

  await Payment.create({
    kind: 'charge',
    stage:
      stage === 'balance' ? 'balance' : bookings.some((b) => b.amounts.payNow < b.amounts.total) ? 'advance' : 'full',
    bookingIds: bookings.map((b) => b._id),
    bookingId: bookings.length === 1 ? bookings[0]._id : undefined,
    userId: user._id,
    amount,
    razorpayId: order.id,
    razorpayOrderId: order.id,
    status: 'created',
    raw: { order, allocations: allocations.map((a) => ({ bookingId: String(a.bookingId), amount: a.amount })) },
  });
  const field = stage === 'balance' ? 'payment.balanceOrderId' : 'payment.orderId';
  await Booking.updateMany({ _id: { $in: bookings.map((b) => b._id) } }, { [field]: order.id });

  return { id: order.id, amount, currency: 'INR', keyId: gateway.keyId, mode: gateway.mode, stage };
}

function allocationFor(charge, bookingId) {
  const list = charge.raw?.allocations ?? [];
  const hit = list.find((a) => a.bookingId === String(bookingId));
  return hit ? hit.amount : charge.amount;
}

export async function markOrderPaid({ orderId, paymentId, raw, userId }) {
  const result = await runInTransaction(async (session) => {
    const charge = await Payment.findOne({ kind: 'charge', razorpayOrderId: orderId }).session(session);
    if (!charge) throw new AppError(404, 'ORDER_NOT_FOUND', 'Payment order not found');
    if (userId && !charge.userId.equals(userId)) throw new AppError(404, 'ORDER_NOT_FOUND', 'Payment order not found');
    if (charge.status === 'success') return { charge, alreadyPaid: true, bookings: [] };

    charge.status = 'success';
    charge.razorpayPaymentId = paymentId;
    if (raw) charge.raw = { ...charge.raw, payment: raw };
    await charge.save({ session });

    const bookings = await Booking.find({ _id: { $in: charge.bookingIds } }).session(session);
    const updated = [];
    for (const booking of bookings) {
      const share = allocationFor(charge, booking._id);
      if (charge.stage === 'balance') {
        booking.payment.balancePaymentId = paymentId;
        booking.payment.balancePaidAt = new Date();
      } else {
        booking.payment.orderId = orderId;
        booking.payment.paymentId = paymentId;
        booking.payment.paidAt = new Date();
      }
      booking.payment.paidAmount = (booking.payment.paidAmount ?? 0) + share;
      if (booking.status === 'awaiting_payment') {
        transition(booking, PAID_FROM[booking.source] ?? 'pending_vendor', charge.userId, 'Payment received');
        updated.push(booking);
      }
      await booking.save({ session });
    }
    if (charge.stage !== 'balance') await Cart.updateOne({ userId: charge.userId }, { items: [] }, { session });
    return { charge, alreadyPaid: false, bookings: updated };
  });

  for (const booking of result.bookings) {
    if (booking.source === 'quote' && booking.amounts.advancePayout > 0) await queuePayout(booking, 'advance');
  }
  return result;
}

export async function markOrderFailed({ orderId, raw }) {
  const charge = await Payment.findOne({ kind: 'charge', razorpayOrderId: orderId });
  if (!charge || charge.status === 'success') return charge;
  charge.status = 'failed';
  if (raw) charge.raw = { ...charge.raw, payment: raw };
  await charge.save();
  return charge;
}

export async function refundedSoFar(bookingId) {
  const rows = await Payment.find({
    bookingId,
    kind: { $in: ['refund', 'deposit_refund'] },
    status: { $in: ['created', 'success'] },
  }).select('amount');
  return rows.reduce((sum, r) => sum + r.amount, 0);
}

export async function refundBooking(booking, amount, { kind = 'refund', note } = {}) {
  if (!booking.payment?.paymentId || amount <= 0) return null;
  const refundable = (booking.payment.paidAmount ?? 0) - (await refundedSoFar(booking._id));
  const toRefund = Math.min(amount, Math.max(0, refundable));
  if (toRefund <= 0) return null;

  const record = new Payment({
    kind,
    bookingId: booking._id,
    userId: booking.customerId,
    vendorId: booking.vendorId,
    amount: toRefund,
    razorpayOrderId: booking.payment.orderId,
    razorpayPaymentId: booking.payment.paymentId,
    note,
  });
  try {
    const refund = await getGateway().refund(booking.payment.paymentId, {
      amount: toRefund,
      notes: { bookingNo: booking.bookingNo, kind },
    });
    record.razorpayId = refund.id;
    record.status = refund.status === 'processed' ? 'success' : 'created';
    record.raw = refund;
  } catch (err) {
    record.status = 'failed';
    record.raw = { error: err.message ?? String(err) };
  }
  await record.save();
  return record;
}

export async function markRefundProcessed({ refundId, raw }) {
  return Payment.findOneAndUpdate(
    { razorpayId: refundId, kind: { $in: ['refund', 'deposit_refund'] } },
    { status: 'success', raw },
    { returnDocument: 'after' },
  );
}

export async function returnCredit(booking, amount, reason) {
  if (amount <= 0) return 0;
  await User.updateOne({ _id: booking.customerId }, { $inc: { creditBalance: amount } });
  booking.statusHistory.push({ status: booking.status, at: new Date(), note: `₹${amount / 100} credit: ${reason}` });
  return amount;
}

export async function queuePayout(booking, stage = 'final') {
  const existing = await Payment.findOne({ kind: 'payout', bookingId: booking._id, stage });
  if (existing) return existing;
  const advance = await Payment.findOne({ kind: 'payout', bookingId: booking._id, stage: 'advance' });
  const amount =
    stage === 'advance'
      ? booking.amounts.advancePayout
      : stage === 'protection'
        ? booking.amounts.protectionPayout
        : booking.amounts.vendorPayout - (advance ? advance.amount : 0) - (booking.amounts.protectionPayout ?? 0);
  return Payment.create({
    kind: 'payout',
    stage,
    bookingId: booking._id,
    vendorId: booking.vendorId,
    amount: Math.max(0, amount),
    status: 'created',
    note: stage === 'advance' ? 'Service advance for material costs' : 'Waiting for admin release',
  });
}

export async function stopUnpaidPayouts(bookingId, session) {
  await Payment.deleteMany({ kind: 'payout', bookingId, status: { $ne: 'success' } }, { session });
}

export async function releasePayout(admin, bookingId) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  if (booking.status === 'completed') await queuePayout(booking, 'final');

  const pending = await Payment.find({ kind: 'payout', bookingId, status: { $ne: 'success' } }).sort({ createdAt: 1 });
  const eligible = pending.filter((p) =>
    p.stage === 'advance' ? PAYOUT_READY.includes(booking.status) : booking.status === 'completed',
  );
  if (!eligible.length) {
    const released = await Payment.exists({ kind: 'payout', bookingId, status: 'success' });
    if (released && !pending.length) throw new AppError(409, 'PAYOUT_RELEASED', 'This payout was already released');
    throw new AppError(409, 'PAYOUT_NOT_READY', 'Payouts are released only after the booking is completed');
  }

  const now = new Date();
  for (const payout of eligible) {
    payout.status = 'success';
    payout.razorpayId = `pout_sim_${randomId(8)}`;
    payout.releasedBy = admin._id;
    payout.note = `Simulated ${payout.stage} payout (Razorpay test mode)`;
    await payout.save();
  }
  if (eligible.some((p) => p.stage !== 'advance')) booking.payoutAt = now;
  booking.statusHistory.push({
    status: booking.status,
    at: now,
    by: admin._id,
    note: `Vendor payout released: ${eligible.map((p) => p.stage).join(', ')}`,
  });
  await booking.save();
  return { payout: eligible[eligible.length - 1], payouts: eligible, booking };
}
