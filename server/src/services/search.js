import mongoose from 'mongoose';
import { Category, Listing } from '../models/index.js';
import { escapeRegex } from '../utils/validators.js';
import { getAvailability } from './availability.js';

const SORTS = {
  distance: { distanceM: 1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  rating: { ratingAvg: -1, ratingCount: -1 },
  newest: { isFeatured: -1, createdAt: -1 },
};

async function resolveCategoryIds(category) {
  const filter = mongoose.isValidObjectId(category) ? { _id: category } : { slug: category.toLowerCase() };
  const root = await Category.findOne(filter).select('_id');
  if (!root) return [];
  const children = await Category.find({ parentId: root._id }).select('_id');
  return [root._id, ...children.map((c) => c._id)];
}

export async function searchListings(params) {
  const { q, category, type, lat, lng, radiusKm, startDate, endDate, minPrice, maxPrice, rating, page, limit } = params;
  const hasGeo = lat != null && lng != null;

  const match = { status: 'active' };
  if (type) match.type = type;
  if (category) match.categoryId = { $in: await resolveCategoryIds(category) };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    match.$or = [{ title: rx }, { tags: rx }, { description: rx }];
  }

  const priceMatch = {};
  if (minPrice != null) priceMatch.$gte = minPrice;
  if (maxPrice != null) priceMatch.$lte = maxPrice;

  const pipeline = [
    hasGeo
      ? {
          $geoNear: {
            near: { type: 'Point', coordinates: [lng, lat] },
            distanceField: 'distanceM',
            maxDistance: radiusKm * 1000,
            spherical: true,
            query: match,
          },
        }
      : { $match: match },
    { $addFields: { price: { $ifNull: ['$pricePerDay', '$priceFrom'] } } },
  ];
  if (Object.keys(priceMatch).length) pipeline.push({ $match: { price: priceMatch } });
  if (rating != null) pipeline.push({ $match: { ratingAvg: { $gte: rating } } });

  const sortKey = params.sort ?? (hasGeo ? 'distance' : 'newest');
  const sort = sortKey === 'distance' && !hasGeo ? SORTS.newest : SORTS[sortKey];

  pipeline.push({
    $facet: {
      items: [
        { $sort: { ...sort, _id: 1 } },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        { $lookup: { from: 'categories', localField: 'categoryId', foreignField: '_id', as: 'category' } },
        { $lookup: { from: 'vendors', localField: 'vendorId', foreignField: '_id', as: 'vendor' } },
        { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
        { $unwind: { path: '$vendor', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 0,
            id: '$_id',
            type: 1,
            title: 1,
            description: 1,
            quantity: 1,
            pricePerDay: 1,
            depositPerUnit: 1,
            minDays: 1,
            maxDays: 1,
            priceFrom: 1,
            priceTo: 1,
            priceUnit: 1,
            rating: '$ratingAvg',
            ratingCount: 1,
            image: { $arrayElemAt: ['$images.url', 0] },
            images: 1,
            categoryId: 1,
            category: '$category.name',
            isFeatured: 1,
            delivery: 1,
            setup: 1,
            bulkPricing: 1,
            location: 1,
            vendor: { id: '$vendor._id', businessName: '$vendor.businessName', ratingAvg: '$vendor.ratingAvg' },
            distanceKm: hasGeo ? { $round: [{ $divide: ['$distanceM', 1000] }, 1] } : null,
          },
        },
      ],
      total: [{ $count: 'count' }],
    },
  });

  const [result] = await Listing.aggregate(pipeline);
  let items = result.items;

  if (startDate && endDate) {
    const checked = await Promise.all(
      items.map(async (item) => {
        const days = await getAvailability({ _id: item.id, quantity: item.quantity ?? 1 }, startDate, endDate);
        return { ...item, availableQty: Math.min(...days.map((d) => d.free)) };
      }),
    );
    items = checked.filter((item) => item.availableQty > 0);
  }

  return { items, meta: { page, limit, total: result.total[0]?.count ?? 0 } };
}
