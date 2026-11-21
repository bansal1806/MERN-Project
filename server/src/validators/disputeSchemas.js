import { z } from 'zod';
import { DISPUTE_REASONS } from '../models/index.js';
import { money, objectId } from '../utils/validators.js';

export const raiseDisputeSchema = z.object({
  bookingId: objectId,
  reason: z.enum(DISPUTE_REASONS),
  claimAmount: money.default(0),
  evidence: z.array(z.url()).max(10).default([]),
  message: z.string().trim().max(1000).optional(),
});

export const disputeResponseSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  files: z.array(z.url()).max(10).default([]),
});

export const resolveDisputeSchema = z
  .object({
    customerShare: money.optional(),
    vendorShare: money.optional(),
    refundAll: z.boolean().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .refine((v) => v.refundAll || (v.customerShare != null && v.vendorShare != null), {
    message: 'Give customerShare and vendorShare, or set refundAll',
    path: ['customerShare'],
  });
