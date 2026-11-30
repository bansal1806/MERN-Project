import { Booking, Listing } from '../models/index.js';
import { endOfDay, toDay } from '../utils/dates.js';
import { bumpCatalog } from './cache.js';

const MONEY_STATUSES = ['confirmed', 'delivered', 'in_use', 'returned', 'disputed', 'completed'];
const FORMATS = { day: '%Y-%m-%d', week: '%G-W%V', month: '%Y-%m' };

export async function expireFeatured(now = new Date()) {
  const res = await Listing.updateMany({ isFeatured: true, featuredUntil: { $lt: toDay(now) } }, { isFeatured: false });
  if (res.modifiedCount) await bumpCatalog();
  return res.modifiedCount;
}

export async function timeseries({ from, to, interval }) {
  const end = to ? endOfDay(to) : new Date();
  const start = from ?? new Date(end.getTime() - 30 * 24 * 3600 * 1000);
  return Booking.aggregate([
    { $match: { createdAt: { $gte: start, $lte: end }, status: { $in: MONEY_STATUSES } } },
    {
      $group: {
        _id: { $dateToString: { format: FORMATS[interval], date: '$createdAt', timezone: 'Asia/Kolkata' } },
        bookings: { $sum: 1 },
        gmv: { $sum: { $subtract: ['$amounts.total', '$amounts.deposit'] } },
        revenue: { $sum: { $add: ['$amounts.commission', '$amounts.convenienceFee', '$amounts.protectionFee'] } },
      },
    },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, period: '$_id', bookings: 1, gmv: 1, revenue: 1 } },
  ]);
}

export async function topCategories({ from, to, limit }) {
  const match = { status: { $in: MONEY_STATUSES } };
  if (from || to) match.createdAt = { ...(from && { $gte: from }), ...(to && { $lte: endOfDay(to) }) };
  return Booking.aggregate([
    { $match: match },
    { $unwind: '$items' },
    { $lookup: { from: 'listings', localField: 'items.listingId', foreignField: '_id', as: 'listing' } },
    { $unwind: '$listing' },
    { $group: { _id: '$listing.categoryId', bookings: { $addToSet: '$_id' }, rent: { $sum: '$items.lineTotal' } } },
    { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'category' } },
    { $unwind: '$category' },
    { $project: { _id: 0, categoryId: '$_id', name: '$category.name', bookings: { $size: '$bookings' }, rent: 1 } },
    { $sort: { rent: -1 } },
    { $limit: limit },
  ]);
}
