import { z } from 'zod';
import { PRICE_UNITS } from '../models/index.js';
import { settings } from '../config/settings.js';
import { daysBetweenInclusive } from '../utils/dates.js';
import { day, money, objectId, pagination, pointInput } from '../utils/validators.js';

export const searchQuery = pagination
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
  .refine((v) => (v.startDate == null) === (v.endDate == null), {
    message: 'Send both startDate and endDate',
    path: ['startDate'],
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    message: 'endDate must be on or after startDate',
    path: ['endDate'],
  })
  .refine((v) => !v.startDate || !v.endDate || daysBetweenInclusive(v.startDate, v.endDate) <= 90, {
    message: 'Range can be at most 90 days',
    path: ['endDate'],
  });

export const unblockSchema = z.object({ dates: z.array(day).min(1).max(60) });

export const availabilityQuery = z
  .object({ startDate: day, endDate: day })
  .refine((v) => v.endDate >= v.startDate, { message: 'endDate must be after startDate', path: ['endDate'] })
  .refine((v) => daysBetweenInclusive(v.startDate, v.endDate) <= 90, {
    message: 'Range can be at most 90 days',
    path: ['endDate'],
  });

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

export const createListingSchema = listingFields
  .required({ type: true, categoryId: true, title: true })
  .superRefine((v, ctx) => {
    if (v.type === 'rental' && v.pricePerDay == null) {
      ctx.addIssue({ code: 'custom', message: 'Rental listings need pricePerDay', path: ['pricePerDay'] });
    }
    if (v.type === 'service' && (v.priceFrom == null || !v.priceUnit)) {
      ctx.addIssue({ code: 'custom', message: 'Service listings need priceFrom and priceUnit', path: ['priceFrom'] });
    }
  });

export const updateListingSchema = listingFields
  .omit({ type: true })
  .extend({ status: z.enum(['active', 'paused']).optional() });

export const blockSchema = z.object({
  dates: z.array(day).min(1).max(60),
  qty: z.number().int().min(1).optional(),
  reason: z.string().max(200).optional(),
});
