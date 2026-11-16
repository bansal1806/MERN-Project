import { z } from 'zod';
import { Booking, Dispute, Listing, User, Vendor, BOOKING_STATUSES, LISTING_STATUSES, VENDOR_STATUSES } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { ok } from '../utils/respond.js';
import { day, idParam, money, objectId, pagination } from '../utils/validators.js';
import { resolveDispute as runResolve } from '../services/dispute.js';

const vendorListSchema = pagination.extend({ status: z.enum(VENDOR_STATUSES).optional() });
const listingListSchema = pagination.extend({ status: z.enum(LISTING_STATUSES).default('pending_review') });
const bookingListSchema = pagination.extend({ status: z.enum(BOOKING_STATUSES).optional(), vendorId: objectId.optional() });
const disputeListSchema = pagination.extend({ status: z.enum(['open', 'resolved']).default('open') });

const vendorStatusSchema = z.object({
  status: z.enum(['approved', 'rejected', 'suspended']),
  reason: z.string().trim().max(300).optional(),
});
const listingStatusSchema = z.object({
  status: z.enum(['active', 'rejected', 'paused']),
  reason: z.string().trim().max(300).optional(),
});
const resolveSchema = z.object({ customerShare: money, vendorShare: money, note: z.string().trim().max(500).optional() });
const summarySchema = z.object({ from: day.optional(), to: day.optional() });

async function paged(model, filter, { page, limit }, build) {
  const [rows, total] = await Promise.all([
    build(model.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)),
    model.countDocuments(filter),
  ]);
  return { rows, meta: { page, limit, total } };
}

export async function listVendors(req, res) {
  const params = vendorListSchema.parse(req.query);
  const filter = params.status ? { status: params.status } : {};
  const { rows, meta } = await paged(Vendor, filter, params, (q) => q.populate('userId', 'name phone'));
  ok(res, rows, { meta });
}

export async function setVendorStatus(req, res) {
  const { status, reason } = vendorStatusSchema.parse(req.body);
  const vendor = await Vendor.findById(idParam(req));
  if (!vendor) throw new ApiError(404, 'VENDOR_NOT_FOUND', 'Vendor not found');
  if (status === 'approved' && (!vendor.address || !vendor.location || !vendor.vendorType?.length)) {
    throw new ApiError(409, 'VENDOR_INCOMPLETE', 'Vendor must add address, map location and vendor type before approval');
  }

  vendor.status = status;
  vendor.statusReason = reason;
  await vendor.save();

  if (status === 'approved') await User.updateOne({ _id: vendor.userId }, { $addToSet: { roles: 'vendor' } });
  if (status === 'suspended') await Listing.updateMany({ vendorId: vendor._id, status: 'active' }, { status: 'paused' });

  ok(res, vendor);
}

export async function listListings(req, res) {
  const params = listingListSchema.parse(req.query);
  const { rows, meta } = await paged(Listing, { status: params.status }, params, (q) =>
    q.populate('vendorId', 'businessName status').populate('categoryId', 'name'),
  );
  ok(res, rows, { meta });
}

export async function setListingStatus(req, res) {
  const { status, reason } = listingStatusSchema.parse(req.body);
  const listing = await Listing.findById(idParam(req)).populate('vendorId', 'status');
  if (!listing) throw new ApiError(404, 'LISTING_NOT_FOUND', 'Listing not found');
  if (status === 'active' && listing.vendorId?.status !== 'approved') {
    throw new ApiError(409, 'VENDOR_NOT_APPROVED', 'Approve the vendor before their listings');
  }

  listing.status = status;
  listing.statusReason = reason;
  if (status === 'active' && !listing.approvedAt) listing.approvedAt = new Date();
  await listing.save();
  ok(res, listing);
}

export async function listBookings(req, res) {
  const params = bookingListSchema.parse(req.query);
  const filter = {};
  if (params.status) filter.status = params.status;
  if (params.vendorId) filter.vendorId = params.vendorId;
  const { rows, meta } = await paged(Booking, filter, params, (q) =>
    q.populate('customerId', 'name phone').populate('vendorId', 'businessName'),
  );
  ok(res, rows, { meta });
}

export async function listDisputes(req, res) {
  const params = disputeListSchema.parse(req.query);
  const { rows, meta } = await paged(Dispute, { status: params.status }, params, (q) =>
    q.populate({
      path: 'bookingId',
      select: 'bookingNo amounts.deposit amounts.total status startDate endDate customerId vendorId items handover',
      populate: [
        { path: 'customerId', select: 'name phone' },
        { path: 'vendorId', select: 'businessName' },
      ],
    }),
  );
  ok(res, rows, { meta });
}

export async function resolveDispute(req, res) {
  const data = resolveSchema.parse(req.body);
  ok(res, await runResolve(req.user, idParam(req), data));
}

export async function summary(req, res) {
  const { from, to } = summarySchema.parse(req.query);
  const range = {};
  if (from || to) range.createdAt = { ...(from && { $gte: from }), ...(to && { $lte: to }) };

  const [byStatus, money, openDisputes, vendors] = await Promise.all([
    Booking.aggregate([{ $match: range }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Booking.aggregate([
      { $match: { ...range, status: { $in: ['confirmed', 'delivered', 'in_use', 'returned', 'disputed', 'completed'] } } },
      {
        $group: {
          _id: null,
          bookings: { $sum: 1 },
          gmv: { $sum: { $subtract: ['$amounts.total', '$amounts.deposit'] } },
          commission: { $sum: '$amounts.commission' },
          fees: { $sum: { $add: ['$amounts.convenienceFee', '$amounts.protectionFee'] } },
        },
      },
    ]),
    Dispute.countDocuments({ status: 'open' }),
    Vendor.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const totals = money[0] ?? { bookings: 0, gmv: 0, commission: 0, fees: 0 };
  ok(res, {
    bookingsByStatus: Object.fromEntries(byStatus.map((r) => [r._id, r.count])),
    activeBookings: totals.bookings,
    gmv: totals.gmv,
    revenue: totals.commission + totals.fees,
    commission: totals.commission,
    fees: totals.fees,
    openDisputes,
    vendorsByStatus: Object.fromEntries(vendors.map((r) => [r._id, r.count])),
  });
}
