import { z } from 'zod';
import { Listing } from '../models/index.js';
import { settings } from '../config/settings.js';
import { ApiError } from '../utils/ApiError.js';
import { ok } from '../utils/respond.js';
import { daysBetweenInclusive } from '../utils/dates.js';
import { day, idParam, pagination } from '../utils/validators.js';
import { searchListings } from '../services/search.js';
import { getAvailability } from '../services/availability.js';

const searchSchema = pagination
  .extend({
    q: z.string().trim().max(100).optional(),
    category: z.string().trim().max(60).optional(),
    type: z.enum(['rental', 'service']).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    radiusKm: z.coerce.number().min(1).max(100).default(settings.defaultRadiusKm),
    startDate: day.optional(),
    endDate: day.optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    rating: z.coerce.number().min(0).max(5).optional(),
    sort: z.enum(['distance', 'price_asc', 'price_desc', 'rating', 'newest']).optional(),
  })
  .refine((v) => (v.lat == null) === (v.lng == null), { message: 'Send both lat and lng', path: ['lat'] })
  .refine((v) => (v.startDate == null) === (v.endDate == null), { message: 'Send both startDate and endDate', path: ['startDate'] });

const rangeSchema = z
  .object({ startDate: day, endDate: day })
  .refine((v) => v.endDate >= v.startDate, { message: 'endDate must be after startDate', path: ['endDate'] })
  .refine((v) => daysBetweenInclusive(v.startDate, v.endDate) <= 90, { message: 'Range can be at most 90 days', path: ['endDate'] });

export async function search(req, res) {
  const params = searchSchema.parse(req.query);
  const { items, meta } = await searchListings(params);
  ok(res, items, { meta });
}

async function findActive(id) {
  const listing = await Listing.findOne({ _id: id, status: 'active' })
    .populate('categoryId', 'name slug')
    .populate('vendorId', 'businessName logoUrl ratingAvg ratingCount serviceRadiusKm');
  if (!listing) throw new ApiError(404, 'LISTING_NOT_FOUND', 'Listing not found');
  return listing;
}

export async function getListing(req, res) {
  ok(res, await findActive(idParam(req)));
}

export async function availability(req, res) {
  const { startDate, endDate } = rangeSchema.parse(req.query);
  const listing = await findActive(idParam(req));
  const days = await getAvailability(listing, startDate, endDate);
  ok(res, { listingId: listing.id, quantity: listing.quantity, bufferDays: settings.bufferDays, days });
}
