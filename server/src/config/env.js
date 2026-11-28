import dotenv from 'dotenv';
import { z } from 'zod';

if (process.env.NODE_ENV !== 'test') dotenv.config({ quiet: true });

const secret = (name) => z.string().min(32, `${name} must be at least 32 characters`);
const optional = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().default(5000),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
    API_RATE_LIMIT: z.coerce.number().int().min(10).max(100000).default(100),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    CLIENT_URL: z.string().default('http://localhost:5173'),
    JWT_ACCESS_SECRET: secret('JWT_ACCESS_SECRET'),
    JWT_REFRESH_SECRET: secret('JWT_REFRESH_SECRET'),
    ACCESS_TOKEN_TTL_MIN: z.coerce.number().int().min(1).default(15),
    REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).default(7),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
    ADMIN_SIGNUP_CODE: optional(z.string().min(8, 'ADMIN_SIGNUP_CODE must be at least 8 characters')),
    RAZORPAY_KEY_ID: optional(z.string().startsWith('rzp_', 'RAZORPAY_KEY_ID should start with rzp_')),
    RAZORPAY_KEY_SECRET: optional(z.string().min(8)),
    RAZORPAY_WEBHOOK_SECRET: optional(z.string().min(8)),
    CLOUDINARY_CLOUD_NAME: optional(z.string().min(1)),
    CLOUDINARY_API_KEY: optional(z.string().min(1)),
    CLOUDINARY_API_SECRET: optional(z.string().min(1)),
    REDIS_URL: optional(z.string().min(1)),
    SMTP_HOST: optional(z.string().min(1)),
    SMTP_PORT: z.coerce.number().int().default(587),
    SMTP_USER: optional(z.string().min(1)),
    SMTP_PASS: optional(z.string().min(1)),
    MAIL_FROM: z.string().default('Utsav Rent <no-reply@utsavrent.in>'),
    NOMINATIM_URL: z.string().default('https://nominatim.openstreetmap.org'),
    GEOCODE_USER_AGENT: z.string().default('UtsavRent/1.0 (student project)'),
    PAYMENT_TIMEOUT_MIN: z.coerce.number().int().min(1).default(30),
    CLAIM_RESPONSE_MIN: z.coerce.number().int().min(1).default(2880),
    CONDITION_DEADLINE_MIN: z.coerce.number().int().min(1).default(1440),
    VENDOR_REPLY_TIMEOUT_MIN: z.coerce.number().int().min(1).default(360),
    PAYOUT_DELAY_MIN: z.coerce.number().int().min(1).default(2880),
    JOBS_CRON: z.string().default('* * * * *'),
  })
  .superRefine((v, ctx) => {
    if (v.NODE_ENV !== 'production') return;
    for (const key of ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']) {
      if (!v[key]) ctx.addIssue({ code: 'custom', path: [key], message: `${key} is required in production` });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:');
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;
export const clientOrigins = env.CLIENT_URL.split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean);
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
