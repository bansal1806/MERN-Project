import { z } from 'zod';
import { phoneSchema, pointInput } from '../utils/validators.js';

const addressInput = z.object({
  label: z.string().trim().max(30).optional(),
  line1: z.string().trim().min(3).max(200),
  city: z.string().trim().max(60).optional(),
  pincode: z
    .string()
    .regex(/^\d{6}$/, 'Pincode must be 6 digits')
    .optional(),
  location: pointInput.optional(),
});

export const updateMeSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  phone: phoneSchema.optional(),
  avatarUrl: z.url().optional(),
  addresses: z.array(addressInput).max(10).optional(),
});
