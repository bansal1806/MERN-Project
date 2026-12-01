import { Booking, Dispute } from '../models/index.js';
import { settings } from '../config/settings.js';
import { AppError } from '../utils/AppError.js';
import { HOUR } from '../utils/dates.js';
import { runInTransaction } from '../utils/transaction.js';
import { domainEvents } from '../utils/events.js';
import { bookingRole } from './access.js';
import { transition } from './stateMachine.js';
import { queuePayout, refundBooking, returnCredit } from './payment.js';

async function loadBookingFor(user, bookingId) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  const role = await bookingRole(user, booking);
  if (!role) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  return { booking, role };
}

function reportWindowHours(booking) {
  return booking.source === 'quote' ? settings.disputeWindowHours : settings.deliveryReportHours;
}

export function reportDeadline(booking) {
  if (!['delivered', 'in_use'].includes(booking.status)) return null;
  const { customerConfirmedAt, deliveredAt } = booking.handover ?? {};
  const from = booking.source === 'quote' ? (customerConfirmedAt ?? deliveredAt) : deliveredAt;
  return from ? new Date(from.getTime() + reportWindowHours(booking) * HOUR) : null;
}

function assertCanRaise(booking, reason, now = Date.now()) {
  if (reason === 'damage') {
    throw new AppError(
      409,
      'USE_DAMAGE_CLAIM',
      'Damage is reported by the vendor at pickup, and disputed through the claim',
    );
  }
  if (reason === 'no_show') {
    if (booking.status !== 'confirmed' || now < booking.startDate.getTime()) {
      throw new AppError(
        409,
        'CANNOT_DISPUTE',
        'A no-show can be reported only after the start date of a confirmed booking',
      );
    }
    return;
  }
  if (!['delivered', 'in_use'].includes(booking.status)) {
    throw new AppError(409, 'CANNOT_DISPUTE', 'Problems can be reported only after delivery');
  }
  const deadline = reportDeadline(booking);
  if (deadline && now > deadline.getTime()) {
    throw new AppError(
      409,
      'REPORT_WINDOW_CLOSED',
      `Problems must be reported within ${reportWindowHours(booking)} hours of delivery`,
    );
  }
}

export async function raiseDispute(user, { bookingId, reason, claimAmount, evidence, message }) {
  const { booking, role } = await loadBookingFor(user, bookingId);
  if (role === 'admin') throw new AppError(403, 'FORBIDDEN', 'Only the customer or vendor can raise a dispute');
  assertCanRaise(booking, reason);
  if (await Dispute.exists({ bookingId }))
    throw new AppError(409, 'DISPUTE_EXISTS', 'A dispute already exists for this booking');

  const statusBefore = booking.status;
  return runInTransaction(async (session) => {
    const [dispute] = await Dispute.create(
      [
        {
          bookingId,
          raisedBy: user._id,
          raisedByRole: role,
          reason,
          claimAmount,
          evidence,
          responses: message ? [{ by: user._id, role, message, files: [] }] : [],
        },
      ],
      { session },
    );
    const current = await Booking.findById(bookingId).session(session);
    if (current.status !== statusBefore) {
      throw new AppError(409, 'CONFLICT', 'This booking has just changed. Refresh and try again');
    }
    transition(current, 'disputed', user._id, `Dispute raised: ${reason}`);
    await current.save({ session });
    return dispute;
  });
}

export async function getDisputeFor(user, disputeId) {
  const dispute = await Dispute.findById(disputeId);
  if (!dispute) throw new AppError(404, 'DISPUTE_NOT_FOUND', 'Dispute not found');
  const { role } = await loadBookingFor(user, dispute.bookingId);
  return { dispute, role };
}

export async function disputeForBooking(user, bookingId) {
  const { role } = await loadBookingFor(user, bookingId);
  const dispute = await Dispute.findOne({ bookingId }).populate('responses.by', 'name');
  if (!dispute) throw new AppError(404, 'DISPUTE_NOT_FOUND', 'There is no dispute for this booking');
  return { dispute, role };
}

export async function addResponse(user, disputeId, { message, files }) {
  const { dispute, role } = await getDisputeFor(user, disputeId);
  if (dispute.status !== 'open') throw new AppError(409, 'DISPUTE_CLOSED', 'This dispute is already resolved');
  dispute.responses.push({ by: user._id, role, message, files });
  await dispute.save();
  domainEvents.emit('dispute:response', { dispute, by: user, role });
  return dispute;
}

export async function resolveDispute(admin, disputeId, { customerShare, vendorShare, note, refundAll }) {
  const result = await runInTransaction(async (session) => {
    const dispute = await Dispute.findById(disputeId).session(session);
    if (!dispute) throw new AppError(404, 'DISPUTE_NOT_FOUND', 'Dispute not found');
    if (dispute.status !== 'open') throw new AppError(409, 'DISPUTE_CLOSED', 'This dispute is already resolved');

    const booking = await Booking.findById(dispute.bookingId).session(session);
    const now = new Date();

    if (refundAll) {
      dispute.decision = { customerShare: booking.amounts.total, vendorShare: 0, note, decidedBy: admin._id, at: now };
      dispute.status = 'resolved';
      await dispute.save({ session });
      transition(booking, 'cancelled', admin._id, 'Dispute resolved with a full refund');
      booking.cancellation = {
        by: 'admin',
        reason: note ?? dispute.reason,
        at: now,
        refundAmount: booking.amounts.total,
      };
      await booking.save({ session });
      return { dispute, booking, refundAll: true };
    }

    const { deposit } = booking.amounts;
    if (customerShare + vendorShare !== deposit) {
      throw new AppError(400, 'SPLIT_MISMATCH', `Shares must add up to the deposit of ₹${deposit / 100}`);
    }

    dispute.decision = { customerShare, vendorShare, note, decidedBy: admin._id, at: now };
    dispute.status = 'resolved';
    await dispute.save({ session });

    transition(
      booking,
      'completed',
      admin._id,
      `Dispute resolved: customer ₹${customerShare / 100}, vendor ₹${vendorShare / 100}`,
    );
    booking.depositRefund = { amount: customerShare, refundedAt: now };
    booking.amounts.vendorPayout += vendorShare;
    if (booking.damageClaim?.status === 'disputed') booking.damageClaim.respondedAt = now;
    await booking.save({ session });

    return { dispute, booking };
  });

  if (result.refundAll) {
    await refundBooking(result.booking, result.booking.amounts.total, { note: 'Dispute: full refund' });
    if (result.booking.amounts.creditUsed > 0) {
      await returnCredit(result.booking, result.booking.amounts.creditUsed, 'Dispute: full refund');
      await result.booking.save();
    }
    return { dispute: result.dispute, booking: result.booking };
  }
  await refundBooking(result.booking, customerShare, { kind: 'deposit_refund', note: 'Dispute decision' });
  await queuePayout(result.booking, 'final');
  return result;
}
