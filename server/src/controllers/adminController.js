import { AuditLog, Booking, Coupon, Dispute, Listing, User, Vendor, kycProblems } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { applyChanges } from '../utils/changes.js';
import { endOfDay } from '../utils/dates.js';
import { ok } from '../utils/respond.js';
import { escapeRegex } from '../utils/validators.js';
import { resolveDispute as runResolve } from '../services/dispute.js';
import { audit } from '../services/audit.js';
import { bumpCatalog } from '../services/cache.js';
import { currentSettings, resetSettings, updateSettings } from '../services/settingsService.js';
import { revokeAllForUser } from '../services/tokens.js';
import { timeseries, topCategories } from '../services/admin.js';
import { notify } from '../services/notify.js';

async function paged(model, filter, { page, limit }, build) {
  const [rows, total] = await Promise.all([
    build(
      model
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ),
    model.countDocuments(filter),
  ]);
  return { rows, meta: { page, limit, total } };
}

export async function listVendors(req, res) {
  const filter = req.query.status ? { status: req.query.status } : {};
  const { rows, meta } = await paged(Vendor, filter, req.query, (q) => q.populate('userId', 'name email phone'));
  ok(res, rows, { meta });
}

export async function setVendorStatus(req, res) {
  const { status, reason } = req.body;
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw new AppError(404, 'VENDOR_NOT_FOUND', 'Vendor not found');
  if (status === 'approved') {
    const problems = kycProblems(vendor);
    if (problems.length) {
      throw new AppError(409, 'VENDOR_INCOMPLETE', `Before approval the vendor needs: ${problems.join(', ')}`);
    }
  }

  vendor.status = status;
  vendor.statusReason = reason;
  await vendor.save();

  if (status === 'approved') await User.updateOne({ _id: vendor.userId, role: 'customer' }, { role: 'vendor' });
  if (status === 'suspended')
    await Listing.updateMany({ vendorId: vendor._id, status: 'active' }, { status: 'paused' });
  await bumpCatalog();
  await audit(req.user, `vendor.${status}`, 'vendor', vendor.id, { reason });
  await notify(vendor.userId, {
    type: 'vendor',
    title: `Vendor application ${status}`,
    body: reason ?? `Your vendor account is now ${status}.`,
    link: '/vendor',
  });

  ok(res, vendor);
}

export async function listListings(req, res) {
  const { rows, meta } = await paged(Listing, { status: req.query.status }, req.query, (q) =>
    q.populate('vendorId', 'businessName status').populate('categoryId', 'name'),
  );
  ok(res, rows, { meta });
}

export async function setListingStatus(req, res) {
  const { status, reason } = req.body;
  const listing = await Listing.findById(req.params.id).populate('vendorId', 'status');
  if (!listing) throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found');
  if (status === 'active' && listing.vendorId?.status !== 'approved') {
    throw new AppError(409, 'VENDOR_NOT_APPROVED', 'Approve the vendor before their listings');
  }

  listing.status = status;
  listing.statusReason = reason;
  listing.pausedBy = status === 'paused' ? 'admin' : undefined;
  if (status === 'active' && !listing.approvedAt) listing.approvedAt = new Date();
  await listing.save();
  await bumpCatalog();
  await audit(req.user, `listing.${status}`, 'listing', listing.id, { reason });
  ok(res, listing);
}

export async function listBookings(req, res) {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.vendorId) filter.vendorId = req.query.vendorId;
  if (req.query.opsCheck === 'pending') Object.assign(filter, { 'opsCheck.required': true, 'opsCheck.doneAt': null });
  const { rows, meta } = await paged(Booking, filter, req.query, (q) =>
    q.populate('customerId', 'name email phone').populate('vendorId', 'businessName'),
  );
  ok(res, rows, { meta });
}

export async function listDisputes(req, res) {
  const { rows, meta } = await paged(Dispute, { status: req.query.status }, req.query, (q) =>
    q.populate({
      path: 'bookingId',
      select: 'bookingNo amounts.deposit amounts.total status startDate endDate customerId vendorId items handover',
      populate: [
        { path: 'customerId', select: 'name email phone' },
        { path: 'vendorId', select: 'businessName' },
      ],
    }),
  );
  ok(res, rows, { meta });
}

export async function resolveDispute(req, res) {
  const result = await runResolve(req.user, req.params.id, req.body);
  await audit(req.user, 'dispute.resolve', 'dispute', req.params.id, req.body);
  ok(res, result);
}

export async function summary(req, res) {
  const { from, to } = req.query;
  const range = {};
  if (from || to) range.createdAt = { ...(from && { $gte: from }), ...(to && { $lte: endOfDay(to) }) };

  const [byStatus, money, openDisputes, vendors] = await Promise.all([
    Booking.aggregate([{ $match: range }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Booking.aggregate([
      {
        $match: {
          ...range,
          status: { $in: ['confirmed', 'delivered', 'in_use', 'returned', 'disputed', 'completed'] },
        },
      },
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

export function getSettings(req, res) {
  ok(res, currentSettings());
}

export async function patchSettings(req, res) {
  const before = currentSettings();
  const after = await updateSettings(req.user, req.body);
  await audit(req.user, 'settings.update', 'settings', 'platform', { before, changes: req.body });
  ok(res, after);
}

export async function restoreSettings(req, res) {
  const after = await resetSettings(req.user);
  await audit(req.user, 'settings.reset', 'settings', 'platform');
  ok(res, after);
}

export async function listCoupons(req, res) {
  const filter = req.query.active ? { isActive: req.query.active === 'true' } : {};
  const { rows, meta } = await paged(Coupon, filter, req.query, (q) => q.select('-usedBy'));
  ok(res, rows, { meta });
}

export async function createCoupon(req, res) {
  const coupon = await Coupon.create(req.body);
  await audit(req.user, 'coupon.create', 'coupon', coupon.id, req.body);
  ok(res, coupon, { status: 201 });
}

export async function updateCoupon(req, res) {
  const coupon = await Coupon.findById(req.params.id);
  if (!coupon) throw new AppError(404, 'COUPON_NOT_FOUND', 'Coupon not found');
  applyChanges(coupon, req.body);
  if (coupon.type === 'percent' && coupon.value > 100) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Percent coupons can be at most 100');
  }
  await coupon.save();
  await audit(req.user, 'coupon.update', 'coupon', coupon.id, req.body);
  ok(res, coupon);
}

export async function deactivateCoupon(req, res) {
  const coupon = await Coupon.findByIdAndUpdate(req.params.id, { isActive: false }, { returnDocument: 'after' });
  if (!coupon) throw new AppError(404, 'COUPON_NOT_FOUND', 'Coupon not found');
  await audit(req.user, 'coupon.deactivate', 'coupon', coupon.id);
  ok(res, coupon);
}

export async function listUsers(req, res) {
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.blocked) filter.isBlocked = req.query.blocked === 'true';
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const { rows, meta } = await paged(User, filter, req.query, (q) =>
    q.select('name email phone role isBlocked status creditBalance createdAt'),
  );
  ok(res, rows, { meta });
}

export async function setUserStatus(req, res) {
  if (String(req.params.id) === req.user.id)
    throw new AppError(409, 'CANNOT_BLOCK_SELF', 'You cannot block your own account');
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  user.isBlocked = req.body.isBlocked;
  await user.save();
  if (user.isBlocked) await revokeAllForUser(user._id);
  await audit(req.user, user.isBlocked ? 'user.block' : 'user.unblock', 'user', user.id, { reason: req.body.reason });
  ok(res, user);
}

export async function setFeatured(req, res) {
  const listing = await Listing.findById(req.params.id);
  if (!listing) throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found');
  if (req.body.isFeatured && listing.status !== 'active') {
    throw new AppError(409, 'LISTING_NOT_ACTIVE', 'Only live listings can be featured');
  }
  listing.isFeatured = req.body.isFeatured;
  listing.featuredUntil = req.body.isFeatured ? req.body.featuredUntil : undefined;
  await listing.save();
  await bumpCatalog();
  await audit(req.user, listing.isFeatured ? 'listing.feature' : 'listing.unfeature', 'listing', listing.id, req.body);
  ok(res, listing);
}

export async function completeOpsCheck(req, res) {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  if (!booking.opsCheck?.required)
    throw new AppError(409, 'NO_OPS_CHECK', 'This booking does not need an operations check');
  booking.opsCheck.doneAt = new Date();
  booking.opsCheck.doneBy = req.user._id;
  booking.opsCheck.note = req.body.note;
  await booking.save();
  await audit(req.user, 'booking.ops_check', 'booking', booking.id, req.body);
  ok(res, booking);
}

export async function reportTimeseries(req, res) {
  ok(res, await timeseries(req.query));
}

export async function reportTopCategories(req, res) {
  ok(res, await topCategories(req.query));
}

export async function listAuditLogs(req, res) {
  const filter = {};
  if (req.query.action) filter.action = req.query.action;
  if (req.query.targetType) filter.targetType = req.query.targetType;
  const { rows, meta } = await paged(AuditLog, filter, req.query, (q) => q.populate('actorId', 'name email'));
  ok(res, rows, { meta });
}

export async function verifyKycDoc(req, res) {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw new AppError(404, 'VENDOR_NOT_FOUND', 'Vendor not found');
  const doc = vendor.kycDocs.find((d) => d.kind === req.params.kind);
  if (!doc) throw new AppError(404, 'KYC_NOT_FOUND', `The vendor has not uploaded a ${req.params.kind} document`);
  doc.verified = req.body.verified;
  doc.verifiedAt = req.body.verified ? new Date() : undefined;
  doc.verifiedBy = req.body.verified ? req.user._id : undefined;
  doc.note = req.body.note;
  await vendor.save();
  await audit(req.user, req.body.verified ? 'kyc.verify' : 'kyc.reject', 'vendor', vendor.id, {
    kind: doc.kind,
    note: req.body.note,
  });
  ok(res, { vendorId: vendor.id, kycDocs: vendor.kycDocs, missingForApproval: kycProblems(vendor) });
}
