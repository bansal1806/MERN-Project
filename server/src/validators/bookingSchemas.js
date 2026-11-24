import { z } from 'zod';
import { settings } from '../config/settings.js';
import { addDays, toDay } from '../utils/dates.js';
import { day, money, objectId, pagination } from '../utils/validators.js';

const fulfilment = z.object({ delivery: z.boolean(), setup: z.boolean() }).partial();

export const cartSchema = z
  .object({
    items: z.array(z.object({ listingId: objectId, qty: z.number().int().min(1).max(500) })).max(30),
    startDate: day.nullable().optional(),
    endDate: day.nullable().optional(),
    days: z.number().int().min(1).max(60).optional(),
    fulfilment: fulfilment.optional(),
    protection: z.boolean().optional(),
    eventAddressId: objectId.nullable().optional(),
    couponCode: z.string().trim().max(30).nullable().optional(),
    useCredit: z.boolean().optional(),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    message: 'endDate must be on or after startDate',
    path: ['endDate'],
  })
  .refine((v) => !v.startDate || toDay(v.startDate) >= toDay(new Date()), {
    message: 'startDate cannot be in the past',
    path: ['startDate'],
  });

export const checkoutSchema = z
  .object({
    startDate: day.optional(),
    endDate: day.optional(),
    days: z.number().int().min(1).max(60).optional(),
    eventAddressId: objectId.optional(),
    fulfilment: fulfilment.optional(),
    protection: z.boolean().optional(),
    couponCode: z.string().trim().max(30).optional(),
    useCredit: z.boolean().optional(),
  })
  .refine((v) => !v.days || v.startDate, {
    message: 'Choose a start date along with the number of days',
    path: ['startDate'],
  })
  .transform(({ days, ...v }) => (days ? { ...v, endDate: addDays(v.startDate, days - 1) } : v));

export const bookingListQuery = pagination.extend({ status: z.string().optional() });

export const reasonSchema = z.object({ reason: z.string().trim().min(3).max(300) });

const photos = z
  .array(z.url())
  .min(settings.minHandoverPhotos, `Upload at least ${settings.minHandoverPhotos} photos`)
  .max(10);

export const deliverSchema = z.object({ photos: z.array(z.url()).max(10).default([]) });

const claimItems = z
  .array(
    z.object({
      listingId: objectId,
      level: z.enum(['minor', 'major', 'total_loss']),
      qty: z.number().int().min(1).optional(),
    }),
  )
  .max(20);

const conditionFields = {
  claimAmount: money.optional(),
  claimItems: claimItems.optional(),
  note: z.string().max(500).optional(),
};

const needsClaim = (v) => v.condition !== 'damaged' || v.claimAmount > 0 || v.claimItems?.length > 0;
const claimMessage = {
  message: 'Enter the damage claim amount or pick items from the damage chart',
  path: ['claimAmount'],
};

export const returnSchema = z
  .object({ photos, condition: z.enum(['good', 'damaged']).optional(), ...conditionFields })
  .refine(needsClaim, claimMessage);

export const conditionSchema = z
  .object({ condition: z.enum(['good', 'damaged']), photos: z.array(z.url()).max(10).optional(), ...conditionFields })
  .refine(needsClaim, claimMessage);

export const claimDisputeSchema = z.object({
  message: z.string().trim().min(3).max(1000),
  evidence: z.array(z.url()).max(10).default([]),
});

export const earningsQuery = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM')
    .optional(),
});
