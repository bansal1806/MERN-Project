import { z } from 'zod';
import { Booking, Dispute } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { ok } from '../utils/respond.js';
import { addDays } from '../utils/dates.js';
import { day, idParam, objectId, pagination } from '../utils/validators.js';
import { bookingRole, CONTACT_VISIBLE_STATUSES } from '../services/access.js';
import { cancelBooking, checkout as runCheckout, confirmDelivery as runConfirmDelivery } from '../services/booking.js';

const checkoutSchema = z.object({
  startDate: day.optional(),
  endDate: day.optional(),
  days: z.number().int().min(1).max(60).optional(),
  eventAddressId: objectId.optional(),
  fulfilment: z.object({ delivery: z.boolean(), setup: z.boolean() }).partial().optional(),
  protection: z.boolean().optional(),
  couponCode: z.string().trim().max(30).optional(),
});

const listSchema = pagination.extend({ status: z.string().optional() });
const cancelSchema = z.object({ reason: z.string().trim().min(3).max(300) });

function withVendor(booking) {
  const json = booking.toJSON();
  const vendor = booking.vendorId;
  json.vendorId = vendor?._id ?? vendor;
  json.vendor = vendor?._id && {
    id: vendor._id,
    businessName: vendor.businessName,
    logoUrl: vendor.logoUrl,
    phone: CONTACT_VISIBLE_STATUSES.includes(booking.status) ? vendor.userId?.phone ?? null : null,
  };
  return json;
}

const vendorPopulate = { path: 'vendorId', select: 'businessName logoUrl userId', populate: { path: 'userId', select: 'phone' } };

export async function checkout(req, res) {
  const { days, ...input } = checkoutSchema.parse(req.body);
  if (days) {
    if (!input.startDate) throw new ApiError(400, 'DATES_REQUIRED', 'Choose a start date along with the number of days');
    input.endDate = addDays(input.startDate, days - 1);
  }
  const bookings = await runCheckout(req.user, input);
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
      razorpayOrder: null,
    },
    { status: 201 },
  );
}

export async function listMine(req, res) {
  const { page, limit, status } = listSchema.parse(req.query);
  const filter = { customerId: req.user._id };
  if (status) filter.status = { $in: status.split(',') };
  const [bookings, total] = await Promise.all([
    Booking.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate(vendorPopulate),
    Booking.countDocuments(filter),
  ]);
  ok(res, bookings.map(withVendor), { meta: { page, limit, total } });
}

export async function getOne(req, res) {
  const booking = await Booking.findById(idParam(req)).populate(vendorPopulate);
  if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  const role = await bookingRole(req.user, { customerId: booking.customerId, vendorId: booking.vendorId._id });
  if (!role) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  const dispute = await Dispute.findOne({ bookingId: booking._id });
  ok(res, { ...withVendor(booking), dispute, viewerRole: role });
}

export async function cancel(req, res) {
  const { reason } = cancelSchema.parse(req.body);
  ok(res, await cancelBooking(req.user, idParam(req), reason));
}

export async function confirmDelivery(req, res) {
  ok(res, await runConfirmDelivery(req.user, idParam(req)));
}
