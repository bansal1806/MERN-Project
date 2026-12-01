import { Booking, Listing, Review, Vendor } from '../models/index.js';
import { settings } from '../config/settings.js';
import { AppError } from '../utils/AppError.js';
import { notify, notifyAdmins } from './notify.js';

async function ratingOf(filter) {
  const [row] = await Review.aggregate([
    { $match: filter },
    { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  return { ratingAvg: row ? Math.round(row.avg * 10) / 10 : 0, ratingCount: row?.count ?? 0 };
}

async function applyQualityRules(vendor) {
  if (vendor.ratingCount < settings.reviewMinCount) return null;
  if (vendor.ratingAvg < settings.reviewPauseRating) {
    const paused = await Listing.updateMany(
      { vendorId: vendor._id, status: 'active' },
      { status: 'paused', pausedBy: 'system', statusReason: 'Low ratings' },
    );
    vendor.flaggedForReview = true;
    vendor.flaggedReason = `Rating ${vendor.ratingAvg} after ${vendor.ratingCount} reviews; listings paused`;
    await vendor.save();
    await notify(vendor.userId, {
      type: 'quality',
      title: 'Listings paused',
      body: `Your rating dropped to ${vendor.ratingAvg}. Our team will contact you.`,
      link: '/vendor/listings',
    });
    await notifyAdmins({
      type: 'quality',
      title: 'Vendor paused for low rating',
      body: `${vendor.businessName}: ${vendor.ratingAvg}`,
      link: '/admin/vendors',
    });
    return { action: 'paused', listings: paused.modifiedCount };
  }
  if (vendor.ratingAvg < settings.reviewFlagRating) {
    if (!vendor.flaggedForReview) {
      vendor.flaggedForReview = true;
      vendor.flaggedReason = `Rating ${vendor.ratingAvg} after ${vendor.ratingCount} reviews`;
      await vendor.save();
      await notifyAdmins({
        type: 'quality',
        title: 'Vendor needs review',
        body: `${vendor.businessName}: ${vendor.ratingAvg}`,
      });
    }
    return { action: 'flagged' };
  }
  return null;
}

export async function createReview(user, { bookingId, rating, text }) {
  const booking = await Booking.findOne({ _id: bookingId, customerId: user._id });
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  if (booking.status !== 'completed')
    throw new AppError(409, 'NOT_COMPLETED', 'You can review a booking once it is completed');
  if (await Review.exists({ bookingId }))
    throw new AppError(409, 'REVIEW_EXISTS', 'You have already reviewed this booking');

  const listingIds = booking.items.map((i) => i.listingId).filter(Boolean);
  const review = await Review.create({
    bookingId,
    customerId: user._id,
    vendorId: booking.vendorId,
    listingIds,
    rating,
    text,
  });

  const vendor = await Vendor.findById(booking.vendorId);
  Object.assign(vendor, await ratingOf({ vendorId: vendor._id }));
  await vendor.save();
  for (const listingId of listingIds) {
    await Listing.updateOne({ _id: listingId }, await ratingOf({ listingIds: listingId }));
  }
  const quality = await applyQualityRules(vendor);
  await notify(vendor.userId, {
    type: 'review',
    title: `New ${rating}-star review`,
    body: text?.slice(0, 120) || `For ${booking.bookingNo}`,
    link: `/vendors/${vendor.id}`,
  });
  return { review, vendorRating: { ratingAvg: vendor.ratingAvg, ratingCount: vendor.ratingCount }, quality };
}

export async function listReviews(filter, { page, limit }) {
  const [rows, total] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('customerId', 'name avatarUrl'),
    Review.countDocuments(filter),
  ]);
  return {
    items: rows.map((r) => {
      const json = r.toJSON();
      json.customer = { name: r.customerId?.name?.split(' ')[0] ?? 'Customer', avatarUrl: r.customerId?.avatarUrl };
      delete json.customerId;
      return json;
    }),
    meta: { page, limit, total },
  };
}
