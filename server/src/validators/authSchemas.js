import { z } from 'zod';
import { emailSchema, phoneSchema } from '../utils/validators.js';

const roleSchema = z.enum(['customer', 'vendor', 'admin']).default('customer');

export const registerSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter your name').max(80),
    email: emailSchema,
    password: z.string().min(8, 'Password must be at least 8 characters').max(100),
    phone: z.preprocess((v) => (v === '' ? undefined : v), phoneSchema.optional()),
    role: roleSchema,
    businessName: z.string().trim().max(120).optional(),
    adminCode: z.string().optional(),
    consent: z.boolean().optional(),
  })
  .refine((v) => v.consent === true, {
    message: 'Please accept the terms and privacy policy to create an account',
    path: ['consent'],
  })
  .refine((v) => v.role !== 'vendor' || (v.businessName?.length ?? 0) >= 2, {
    message: 'Enter your business name',
    path: ['businessName'],
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password'),
  role: roleSchema,
});
