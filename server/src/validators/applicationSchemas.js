import { z } from 'zod';
import { APPLICATION_STATUSES, VENDOR_TYPES } from '../models/index.js';
import { emailSchema, pagination, phoneSchema } from '../utils/validators.js';

export const applicationSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(80),
  businessName: z.string().trim().min(2, 'Enter your business name').max(120),
  email: emailSchema,
  phone: phoneSchema,
  vendorType: z
    .array(z.enum(VENDOR_TYPES))
    .min(1, 'Choose at least one category')
    .max(VENDOR_TYPES.length)
    .transform((types) => [...new Set(types)]),
  address: z.string().trim().min(5, 'Enter your business address').max(300),
  description: z.string().trim().max(1000).optional(),
  consent: z.literal(true, 'Please accept the terms and privacy policy to apply'),
});

export const applicationListQuery = pagination.extend({ status: z.enum(APPLICATION_STATUSES).default('new') });

export const applicationReviewSchema = z.object({
  status: z.enum(['contacted', 'rejected']),
  note: z.string().trim().max(300).optional(),
});
