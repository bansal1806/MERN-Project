import { Listing } from '../models/index.js';
import { settings } from '../config/settings.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';
import { searchListings } from '../services/search.js';
import { getAvailability } from '../services/availability.js';

export async function search(req, res) {
  const { items, meta } = await searchListings(req.query);
  ok(res, items, { meta });
}

async function findActive(id) {
  const listing = await Listing.findOne({ _id: id, status: 'active' })
    .populate('categoryId', 'name slug')
    .populate('vendorId', 'businessName logoUrl ratingAvg ratingCount serviceRadiusKm');
  if (!listing) throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found');
  return listing;
}

export async function getListing(req, res) {
  ok(res, await findActive(req.params.id));
}

export async function availability(req, res) {
  const { startDate, endDate } = req.query;
  const listing = await findActive(req.params.id);
  const days = await getAvailability(listing, startDate, endDate);
  ok(res, { listingId: listing.id, quantity: listing.quantity, bufferDays: settings.bufferDays, days });
}
