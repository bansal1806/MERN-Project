import { z } from 'zod';
import { BOOKING_STATUSES, KYC_KINDS, LISTING_STATUSES, VENDOR_STATUSES } from '../models/index.js';
import { day, objectId, pagination } from '../utils/validators.js';

export const vendorListQuery = pagination.extend({ status: z.enum(VENDOR_STATUSES).optional() });

export const listingListQuery = pagination.extend({ status: z.enum(LISTING_STATUSES).default('pending_review') });

export const adminBookingQuery = pagination.extend({
  status: z.enum(BOOKING_STATUSES).optional(),
  vendorId: objectId.optional(),
  opsCheck: z.enum(['pending']).optional(),
});

export const disputeListQuery = pagination.extend({ status: z.enum(['open', 'resolved']).default('open') });

export const vendorStatusSchema = z.object({
  status: z.enum(['approved', 'rejected', 'suspended']),
  reason: z.string().trim().max(300).optional(),
});

export const listingStatusSchema = z.object({
  status: z.enum(['active', 'rejected', 'paused']),
  reason: z.string().trim().max(300).optional(),
});

export const summaryQuery = z.object({ from: day.optional(), to: day.optional() });

const rate = z.number().min(0).max(1);
const paise = z.number().int().min(0);
const count = z.number().int().min(0);

export const settingsSchema = z
  .object({
    commissionRental: rate,
    commissionService: rate,
    repeatCommission: rate,
    repeatCustomerCreditRate: rate,
    convenienceRate: rate,
    convenienceMin: paise,
    convenienceMax: paise,
    protectionRate: rate,
    protectionMin: paise,
    protectionCover: paise,
    fulfilmentMargin: rate,
    gstRate: rate,
    gatewayFeeRate: rate,
    depositMin: paise,
    serviceAdvanceRate: rate,
    vendorCancelCredit: paise,
    disputeWindowHours: count,
    deliveryReportHours: count,
    strikesToSuspend: count,
    strikeWindowDays: count,
    reviewFlagRating: z.number().min(0).max(5),
    reviewPauseRating: z.number().min(0).max(5),
    reviewMinCount: count,
    opsCheckFirstBookings: count,
  })
  .partial()
  .strict()
  .refine((v) => v.convenienceMin == null || v.convenienceMax == null || v.convenienceMax >= v.convenienceMin, {
    message: 'convenienceMax must be at least convenienceMin',
    path: ['convenienceMax'],
  });

const couponFields = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{3,20}$/, 'Use 3 to 20 letters or numbers'),
  description: z.string().max(200).optional(),
  type: z.enum(['percent', 'flat']),
  value: z.number().min(0),
  maxDiscount: paise.optional(),
  minOrder: paise.optional(),
  validFrom: day.optional(),
  validTo: day.optional(),
  usageLimit: z.number().int().min(1).optional(),
  perUserLimit: z.number().int().min(1).optional(),
  isActive: z.boolean().optional(),
});

const couponRules = (v) => v.type !== 'percent' || v.value <= 100;

export const couponCreateSchema = couponFields.refine(couponRules, {
  message: 'Percent coupons can be at most 100',
  path: ['value'],
});
export const couponUpdateSchema = couponFields
  .omit({ code: true })
  .extend({
    description: couponFields.shape.description.nullable(),
    maxDiscount: couponFields.shape.maxDiscount.nullable(),
    validFrom: z.union([z.null(), day]),
    validTo: z.union([z.null(), day]),
    usageLimit: couponFields.shape.usageLimit.nullable(),
  })
  .partial()
  .refine(couponRules, {
    message: 'Percent coupons can be at most 100',
    path: ['value'],
  });
export const couponListQuery = pagination.extend({ active: z.enum(['true', 'false']).optional() });

export const userListQuery = pagination.extend({
  role: z.enum(['customer', 'vendor', 'admin']).optional(),
  q: z.string().trim().max(80).optional(),
  blocked: z.enum(['true', 'false']).optional(),
});
export const userStatusSchema = z.object({ isBlocked: z.boolean(), reason: z.string().max(300).optional() });

export const featuredSchema = z
  .object({ isFeatured: z.boolean(), featuredUntil: day.optional() })
  .refine((v) => !v.isFeatured || v.featuredUntil, {
    message: 'Give featuredUntil when featuring a listing',
    path: ['featuredUntil'],
  });

export const opsCheckSchema = z.object({ note: z.string().trim().max(500).optional() });

export const timeseriesQuery = z.object({
  from: day.optional(),
  to: day.optional(),
  interval: z.enum(['day', 'week', 'month']).default('day'),
});
export const topCategoriesQuery = z.object({
  from: day.optional(),
  to: day.optional(),
  limit: z.coerce.number().int().min(1).max(20).default(5),
});
export const auditQuery = pagination.extend({
  action: z.string().max(60).optional(),
  targetType: z.string().max(40).optional(),
});

export const kycParams = z.object({ id: objectId, kind: z.enum(KYC_KINDS) });
export const kycVerifySchema = z.object({ verified: z.boolean(), note: z.string().trim().max(300).optional() });
