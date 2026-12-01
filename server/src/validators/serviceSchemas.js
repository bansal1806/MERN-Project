import { z } from 'zod';
import { ORGANISATION_TYPES } from '../models/index.js';
import { day, emailSchema, money, objectId, pagination, pointInput } from '../utils/validators.js';

export const requirementSchema = z
  .object({
    eventType: z.string().trim().min(2).max(80),
    eventDate: day,
    endDate: day.optional(),
    guests: z.number().int().min(1).max(100000).optional(),
    budgetMin: money.optional(),
    budgetMax: money.optional(),
    categories: z.array(objectId).max(10).default([]),
    details: z.string().max(2000).default(''),
    address: z.string().trim().max(300).optional(),
    location: pointInput,
    expiresAt: day.optional(),
  })
  .refine((v) => v.budgetMin == null || v.budgetMax == null || v.budgetMax >= v.budgetMin, {
    message: 'budgetMax must be at least budgetMin',
    path: ['budgetMax'],
  })
  .refine((v) => !v.endDate || v.endDate >= v.eventDate, {
    message: 'endDate must be after eventDate',
    path: ['endDate'],
  });

export const quoteSchema = z.object({
  amount: z.number().int().min(100),
  message: z.string().trim().max(1000).optional(),
  listingId: objectId.optional(),
});

export const counterSchema = z.object({
  amount: z.number().int().min(100),
  message: z.string().trim().max(1000).optional(),
});

export const acceptQuoteSchema = z.object({
  payment: z.enum(['advance', 'full']).default('advance'),
  eventAddressId: objectId.optional(),
});

export const reviewSchema = z.object({
  bookingId: objectId,
  rating: z.number().int().min(1).max(5),
  text: z.string().trim().max(2000).default(''),
});

export const reviewListQuery = pagination;

export const organisationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  type: z.enum(ORGANISATION_TYPES),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, 'Invalid GSTIN')
    .optional(),
  billingAddress: z.string().trim().max(300).optional(),
  billingEmail: emailSchema.optional(),
});

export const organisationUpdateSchema = organisationSchema
  .extend({
    gstin: organisationSchema.shape.gstin.nullable(),
    billingAddress: organisationSchema.shape.billingAddress.nullable(),
    billingEmail: organisationSchema.shape.billingEmail.nullable(),
  })
  .partial();

export const geocodeQuery = z.object({ q: z.string().trim().min(3).max(200) });
