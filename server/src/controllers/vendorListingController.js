import { z } from 'zod';
import { AvailabilityBlock, Category, Listing, PRICE_UNITS } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { ok } from '../utils/respond.js';
import { toDay } from '../utils/dates.js';
import { day, idParam, money, objectId, pointInput } from '../utils/validators.js';

const listingFields = z
  .object({
    type: z.enum(['rental', 'service']),
    categoryId: objectId,
    title: z.string().trim().min(3).max(120),
    description: z.string().max(2000),
    tags: z.array(z.string().trim().max(30)).max(20),
    images: z.array(z.object({ url: z.url(), publicId: z.string().optional() })).max(8),
    quantity: z.number().int().min(1),
    pricePerDay: z.number().int().min(100),
    depositPerUnit: money,
    minDays: z.number().int().min(1),
    maxDays: z.number().int().min(1).max(365),
    bulkPricing: z.array(z.object({ minQty: z.number().int().min(2), pricePerDay: z.number().int().min(100) })).max(5),
    delivery: z.object({ available: z.boolean(), feePerKm: money.optional(), baseFee: money.optional() }),
    setup: z.object({ available: z.boolean(), fee: money.optional() }),
    damageChart: z.object({ minor: money, major: money, totalLoss: money }).partial(),
    priceFrom: money,
    priceTo: money,
    priceUnit: z.enum(PRICE_UNITS),
    capacity: z.object({ min: z.number().int().min(0), max: z.number().int().min(1) }).partial(),
    packages: z
      .array(z.object({ name: z.string().trim().min(1), price: money, includes: z.array(z.string()).default([]) }))
      .max(10),
    attributes: z.record(z.string(), z.unknown()),
    location: pointInput,
  })
  .partial();

const createSchema = listingFields
  .required({ type: true, categoryId: true, title: true })
  .superRefine((v, ctx) => {
    if (v.type === 'rental' && v.pricePerDay == null) {
      ctx.addIssue({ code: 'custom', message: 'Rental listings need pricePerDay', path: ['pricePerDay'] });
    }
    if (v.type === 'service' && (v.priceFrom == null || !v.priceUnit)) {
      ctx.addIssue({ code: 'custom', message: 'Service listings need priceFrom and priceUnit', path: ['priceFrom'] });
    }
  });

const updateSchema = listingFields.omit({ type: true }).extend({ status: z.enum(['active', 'paused']).optional() });

const blockSchema = z.object({
  dates: z.array(day).min(1).max(60),
  qty: z.number().int().min(1).optional(),
  reason: z.string().max(200).optional(),
});

async function assertCategory(categoryId) {
  if (!(await Category.exists({ _id: categoryId, isActive: true }))) {
    throw new ApiError(400, 'CATEGORY_INVALID', 'Choose a valid category');
  }
}

async function findOwn(req) {
  const listing = await Listing.findOne({ _id: idParam(req), vendorId: req.vendor._id });
  if (!listing) throw new ApiError(404, 'LISTING_NOT_FOUND', 'Listing not found');
  return listing;
}

export async function listMine(req, res) {
  const listings = await Listing.find({ vendorId: req.vendor._id }).sort({ createdAt: -1 }).populate('categoryId', 'name');
  ok(res, listings);
}

export async function create(req, res) {
  const data = createSchema.parse(req.body);
  await assertCategory(data.categoryId);
  const listing = await Listing.create({
    ...data,
    quantity: data.type === 'rental' ? data.quantity ?? 1 : data.quantity,
    vendorId: req.vendor._id,
    location: data.location ?? { type: 'Point', coordinates: [...req.vendor.location.coordinates] },
    status: 'pending_review',
  });
  ok(res, listing, { status: 201 });
}

export async function update(req, res) {
  const { status, ...data } = updateSchema.parse(req.body);
  const listing = await findOwn(req);
  if (data.categoryId) await assertCategory(data.categoryId);

  if (status === 'paused') {
    if (listing.status !== 'active') throw new ApiError(409, 'INVALID_STATUS', 'Only live listings can be paused');
    listing.status = 'paused';
  }
  if (status === 'active') {
    if (listing.status !== 'paused' || !listing.approvedAt) {
      throw new ApiError(409, 'INVALID_STATUS', 'Only approved, paused listings can be made live again');
    }
    listing.status = 'active';
  }
  if (listing.status === 'rejected' && Object.keys(data).length) listing.status = 'pending_review';

  Object.assign(listing, data);
  await listing.save();
  ok(res, listing);
}

export async function pause(req, res) {
  const listing = await findOwn(req);
  listing.status = 'paused';
  await listing.save();
  ok(res, listing);
}

export async function addBlocks(req, res) {
  const { dates, qty, reason } = blockSchema.parse(req.body);
  const listing = await findOwn(req);
  if (qty && qty > listing.quantity) throw new ApiError(400, 'QTY_TOO_HIGH', `You only have ${listing.quantity} units`);
  const blocks = await AvailabilityBlock.insertMany(
    dates.map((d) => ({ listingId: listing._id, date: toDay(d), qty: qty ?? null, reason })),
  );
  ok(res, blocks, { status: 201 });
}
