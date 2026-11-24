import { z } from 'zod';
import { PAYMENT_KINDS, PAYMENT_STATUSES } from '../models/index.js';
import { objectId, pagination } from '../utils/validators.js';

export const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/, 'Invalid signature format'),
});

export const simulatePaymentSchema = z.object({ orderId: z.string().min(1) });

export const paymentListQuery = pagination.extend({
  kind: z.enum(PAYMENT_KINDS).optional(),
  status: z.enum(PAYMENT_STATUSES).optional(),
  bookingId: objectId.optional(),
});

export const payoutListQuery = pagination.extend({ status: z.enum(['pending', 'released']).default('pending') });

export const bookingIdParams = z.object({ bookingId: objectId });
