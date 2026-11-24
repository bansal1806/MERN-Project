import { z } from 'zod';
import { VENDOR_TYPES, KYC_KINDS } from '../models/index.js';
import { pointInput } from '../utils/validators.js';

const payoutInput = z.object({
  upiId: z
    .string()
    .trim()
    .regex(/^[\w.-]+@[\w]+$/, 'Invalid UPI id')
    .optional(),
  bankLast4: z
    .string()
    .regex(/^\d{4}$/, 'Give the last 4 digits only')
    .optional(),
});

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
  logoUrl: z.url().optional(),
  address: z.string().trim().min(5).max(300).optional(),
  location: pointInput.optional(),
  serviceRadiusKm: z.number().min(1).max(100).optional(),
  payout: payoutInput.optional(),
});
