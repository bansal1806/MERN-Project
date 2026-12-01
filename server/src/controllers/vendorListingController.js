import { AvailabilityBlock, Category, Listing } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';
import { toDay } from '../utils/dates.js';
import { settings } from '../config/settings.js';
import { getAvailability } from '../services/availability.js';

async function assertCategory(categoryId) {
  if (!(await Category.exists({ _id: categoryId, isActive: true }))) {
    throw new AppError(400, 'CATEGORY_INVALID', 'Choose a valid category');
  }
}

async function findOwn(req) {
  const listing = await Listing.findOne({ _id: req.params.id, vendorId: req.vendor._id });
  if (!listing) throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found');
  return listing;
}

export async function listMine(req, res) {
  const listings = await Listing.find({ vendorId: req.vendor._id })
    .sort({ createdAt: -1 })
    .populate('categoryId', 'name');
  ok(res, listings);
}

export async function create(req, res) {
  const data = req.body;
  await assertCategory(data.categoryId);
  const listing = await Listing.create({
    ...data,
    quantity: data.type === 'rental' ? (data.quantity ?? 1) : data.quantity,
    vendorId: req.vendor._id,
    location: data.location ?? { type: 'Point', coordinates: [...req.vendor.location.coordinates] },
    status: 'pending_review',
  });
  ok(res, listing, { status: 201 });
}

function pauseOwn(listing) {
  if (listing.status !== 'active') throw new AppError(409, 'INVALID_STATUS', 'Only live listings can be paused');
  listing.status = 'paused';
  listing.pausedBy = 'vendor';
  listing.statusReason = undefined;
}

function resumeOwn(listing) {
  if (listing.status !== 'paused' || !listing.approvedAt) {
    throw new AppError(409, 'INVALID_STATUS', 'Only approved, paused listings can be made live again');
  }
  if (['admin', 'system'].includes(listing.pausedBy)) {
    throw new AppError(
      409,
      'PAUSED_BY_TEAM',
      'Our team paused this listing, so only they can make it live again. Contact them for help',
    );
  }
  listing.status = 'active';
  listing.pausedBy = undefined;
  listing.statusReason = undefined;
}

export async function update(req, res) {
  const { status, ...data } = req.body;
  const listing = await findOwn(req);
  const before = { status: listing.status, pausedBy: listing.pausedBy ?? null };
  if (data.categoryId) await assertCategory(data.categoryId);

  if (status === 'paused') pauseOwn(listing);
  if (status === 'active') resumeOwn(listing);
  if (listing.status === 'rejected' && Object.keys(data).length) listing.status = 'pending_review';

  Object.assign(listing, data);
  if (listing.isModified('status')) listing.$where = before;
  await listing.save();
  ok(res, listing);
}

export async function pause(req, res) {
  const listing = await findOwn(req);
  pauseOwn(listing);
  listing.$where = { status: 'active' };
  await listing.save();
  ok(res, listing);
}

export async function addBlocks(req, res) {
  const { dates, qty, reason } = req.body;
  const listing = await findOwn(req);
  if (qty && qty > listing.quantity) throw new AppError(400, 'QTY_TOO_HIGH', `You only have ${listing.quantity} units`);
  const blocks = await AvailabilityBlock.insertMany(
    dates.map((d) => ({ listingId: listing._id, date: toDay(d), qty: qty ?? null, reason })),
  );
  ok(res, blocks, { status: 201 });
}

export async function removeBlocks(req, res) {
  const listing = await findOwn(req);
  const { deletedCount } = await AvailabilityBlock.deleteMany({
    listingId: listing._id,
    date: { $in: req.body.dates.map(toDay) },
  });
  ok(res, { removed: deletedCount });
}

export async function calendar(req, res) {
  const listing = await findOwn(req);
  const days = await getAvailability(listing, req.query.startDate, req.query.endDate);
  const blocks = await AvailabilityBlock.find({
    listingId: listing._id,
    date: { $gte: toDay(req.query.startDate), $lte: toDay(req.query.endDate) },
  }).sort({ date: 1 });
  ok(res, {
    listingId: listing.id,
    status: listing.status,
    quantity: listing.quantity,
    bufferDays: settings.bufferDays,
    days,
    blocks,
  });
}
