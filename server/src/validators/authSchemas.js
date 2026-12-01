import { z } from 'zod';
import { emailSchema, phoneSchema } from '../utils/validators.js';

export const registerSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter your name').max(80),
    email: emailSchema,
    password: z.string().min(8, 'Password must be at least 8 characters').max(100),
    phone: z.preprocess((v) => (v === '' ? undefined : v), phoneSchema.optional()),
    role: z.literal('customer', 'Only customers can register here').optional(),
    consent: z.boolean().optional(),
  })
  .refine((v) => v.consent === true, {
    message: 'Please accept the terms and privacy policy to create an account',
    path: ['consent'],
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password'),
});
