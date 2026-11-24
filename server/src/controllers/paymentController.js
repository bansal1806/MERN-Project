import { isProd } from '../config/env.js';
import { Payment, WebhookEvent } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';
import { randomId } from '../utils/crypto.js';
import { getGateway, verifyPaymentSignature, verifyWebhookSignature } from '../services/gateway.js';
import { markOrderFailed, markOrderPaid, markRefundProcessed, releasePayout } from '../services/payment.js';
import { audit } from '../services/audit.js';

function paidResponse(res, result) {
  ok(res, {
    orderId: result.charge.razorpayOrderId,
    paymentId: result.charge.razorpayPaymentId,
    status: result.charge.status,
    alreadyPaid: result.alreadyPaid,
    bookings: result.bookings.map((b) => ({ id: b.id, bookingNo: b.bookingNo, status: b.status })),
  });
}

export async function verify(req, res) {
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body;
  verifyPaymentSignature({ orderId, paymentId, signature });
  paidResponse(res, await markOrderPaid({ orderId, paymentId, userId: req.user._id }));
}

export async function simulate(req, res) {
  if (isProd || getGateway().mode !== 'fake') {
    throw new AppError(404, 'NOT_FOUND', 'Simulated payments are only available with the local fake gateway');
  }
  paidResponse(
    res,
    await markOrderPaid({ orderId: req.body.orderId, paymentId: `pay_fake_${randomId(8)}`, userId: req.user._id }),
  );
}

async function handleEvent(event, payload) {
  const payment = payload?.payment?.entity;
  if (event === 'payment.captured' || event === 'order.paid') {
    const result = await markOrderPaid({ orderId: payment.order_id, paymentId: payment.id, raw: payment });
    return result.alreadyPaid ? 'already paid' : `paid ${result.bookings.length} booking(s)`;
  }
  if (event === 'payment.failed') {
    await markOrderFailed({ orderId: payment.order_id, raw: payment });
    return 'marked failed';
  }
  if (event === 'refund.processed') {
    const refund = payload?.refund?.entity;
    const updated = await markRefundProcessed({ refundId: refund.id, raw: refund });
    return updated ? 'refund confirmed' : 'refund not found';
  }
  return 'ignored';
}

export async function webhook(req, res) {
  const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  verifyWebhookSignature(raw, req.get('x-razorpay-signature'));

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new AppError(400, 'INVALID_JSON', 'Webhook body is not valid JSON');
  }

  const eventId =
    req.get('x-razorpay-event-id') ?? `${body.event}:${body.payload?.payment?.entity?.id ?? body.created_at}`;
  if (await WebhookEvent.exists({ eventId })) return ok(res, { eventId, duplicate: true });

  const result = await handleEvent(body.event, body.payload);
  try {
    await WebhookEvent.create({ eventId, event: body.event, payload: body.payload, result });
  } catch (err) {
    if (err?.code !== 11000) throw err;
    return ok(res, { eventId, duplicate: true });
  }
  ok(res, { eventId, event: body.event, result });
}

export async function listPayments(req, res) {
  const { page, limit, kind, status, bookingId } = req.query;
  const filter = {};
  if (kind) filter.kind = kind;
  if (status) filter.status = status;
  if (bookingId) filter.$or = [{ bookingId }, { bookingIds: bookingId }];
  const [rows, total] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Payment.countDocuments(filter),
  ]);
  ok(res, rows, { meta: { page, limit, total } });
}

export async function listWebhookEvents(req, res) {
  const events = await WebhookEvent.find().sort({ createdAt: -1 }).limit(50);
  ok(res, events);
}

export async function listPayouts(req, res) {
  const { page, limit, status } = req.query;
  const filter = { kind: 'payout', status: status === 'released' ? 'success' : { $ne: 'success' } };
  const [rows, total] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('bookingId', 'bookingNo status amounts.vendorPayout')
      .populate('vendorId', 'businessName payout.upiId'),
    Payment.countDocuments(filter),
  ]);
  ok(res, rows, { meta: { page, limit, total } });
}

export async function release(req, res) {
  const result = await releasePayout(req.user, req.params.bookingId);
  await audit(req.user, 'payout.release', 'booking', req.params.bookingId, {
    payouts: result.payouts.map((p) => ({ stage: p.stage, amount: p.amount })),
  });
  ok(res, result);
}
