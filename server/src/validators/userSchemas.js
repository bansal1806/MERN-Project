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
  phone: phoneSchema.nullable().optional(),
  avatarUrl: z.url().nullable().optional(),
  addresses: z.array(addressInput).max(10).optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters').max(100),
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    message: 'Choose a password different from the current one',
    path: ['newPassword'],
  });
