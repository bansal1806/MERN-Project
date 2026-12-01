import { Booking, Dispute, Payment, Review } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';
import { bookingRole, CONTACT_VISIBLE_STATUSES } from '../services/access.js';
import { reportDeadline } from '../services/dispute.js';
import {
  acceptClaim as runAcceptClaim,
  cancelBooking,
  checkout as runCheckout,
  confirmDelivery as runConfirmDelivery,
  disputeClaim as runDisputeClaim,
  payBalance as runPayBalance,
} from '../services/booking.js';

const vendorPopulate = {
  path: 'vendorId',
  select: 'businessName logoUrl userId',
  populate: { path: 'userId', select: 'phone' },
};

function withVendor(booking) {
  const json = booking.toJSON();
  const vendor = booking.vendorId;
  json.reportBy = reportDeadline(booking);
  json.vendorId = vendor?._id ?? vendor;
  json.vendor = vendor?._id && {
    id: vendor._id,
    businessName: vendor.businessName,
    logoUrl: vendor.logoUrl,
    phone: CONTACT_VISIBLE_STATUSES.includes(booking.status) ? (vendor.userId?.phone ?? null) : null,
  };
  return json;
}

export async function checkout(req, res) {
  const { bookings, razorpayOrder } = await runCheckout(req.user, req.body);
  ok(
    res,
    {
      bookings: bookings.map((b) => ({
        id: b.id,
        bookingNo: b.bookingNo,
        vendorId: b.vendorId,
        status: b.status,
        total: b.amounts.total,
      })),
      total: bookings.reduce((sum, b) => sum + b.amounts.total, 0),
      razorpayOrder,
    },
    { status: 201 },
  );
}

export async function listMine(req, res) {
  const { page, limit, status } = req.query;
  const filter = { customerId: req.user._id };
  if (status) filter.status = { $in: status.split(',') };
  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(vendorPopulate),
    Booking.countDocuments(filter),
  ]);
  const reviewed = new Set(
    (await Review.find({ bookingId: { $in: bookings.map((b) => b._id) } }).select('bookingId')).map((r) =>
      String(r.bookingId),
    ),
  );
  ok(
    res,
    bookings.map((b) => ({ ...withVendor(b), reviewed: reviewed.has(String(b._id)) })),
    { meta: { page, limit, total } },
  );
}

export async function getOne(req, res) {
  const booking = await Booking.findById(req.params.id).populate(vendorPopulate);
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  const role = await bookingRole(req.user, { customerId: booking.customerId, vendorId: booking.vendorId._id });
  if (!role) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  const [dispute, payments, review] = await Promise.all([
    Dispute.findOne({ bookingId: booking._id }),
    Payment.find({ $or: [{ bookingId: booking._id }, { bookingIds: booking._id }] })
      .select('kind amount status razorpayId razorpayOrderId createdAt')
      .sort({ createdAt: 1 }),
    Review.exists({ bookingId: booking._id }),
  ]);
  ok(res, { ...withVendor(booking), dispute, payments, reviewed: Boolean(review), viewerRole: role });
}

export async function cancel(req, res) {
  ok(res, await cancelBooking(req.user, req.params.id, req.body.reason));
}

export async function confirmDelivery(req, res) {
  ok(res, await runConfirmDelivery(req.user, req.params.id));
}

export async function acceptClaim(req, res) {
  ok(res, await runAcceptClaim(req.user, req.params.id));
}

export async function disputeClaim(req, res) {
  ok(res, await runDisputeClaim(req.user, req.params.id, req.body));
}

export async function payBalance(req, res) {
  ok(res, { razorpayOrder: await runPayBalance(req.user, req.params.id) });
}
