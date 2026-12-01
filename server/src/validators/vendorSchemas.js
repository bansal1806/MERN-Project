import { z } from 'zod';
import { VENDOR_TYPES, KYC_KINDS } from '../models/index.js';
import { pointInput } from '../utils/validators.js';

const upiId = z
  .string()
  .trim()
  .regex(/^[\w.-]+@[\w]+$/, 'Invalid UPI id');
const bankLast4 = z.string().regex(/^\d{4}$/, 'Give the last 4 digits only');

const payoutInput = z.object({ upiId: upiId.optional(), bankLast4: bankLast4.optional() });
const payoutChanges = z.object({ upiId: upiId.nullable().optional(), bankLast4: bankLast4.nullable().optional() });

export const applySchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  vendorType: z.array(z.enum(VENDOR_TYPES)).min(1),
  description: z.string().max(2000).optional(),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, 'Invalid GSTIN')
    .optional(),
  pan: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'Invalid PAN')
    .optional(),
  address: z.string().trim().min(5).max(300),
  location: pointInput,
  serviceRadiusKm: z.number().min(1).max(100).optional(),
  kycDocs: z
    .array(z.object({ kind: z.enum(KYC_KINDS), fileKey: z.string().min(1) }))
    .max(10)
    .optional(),
  payout: payoutInput.optional(),
});

export const updateVendorSchema = z.object({
  description: z.string().max(2000).optional(),
  logoUrl: z.url().nullable().optional(),
  address: z.string().trim().min(5).max(300).optional(),
  location: pointInput.optional(),
  serviceRadiusKm: z.number().min(1).max(100).optional(),
  payout: payoutChanges.optional(),
});
