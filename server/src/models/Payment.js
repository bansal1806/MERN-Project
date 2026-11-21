import mongoose from 'mongoose';
import { schemaOptions } from './common.js';

const { ObjectId } = mongoose.Schema.Types;

export const PAYMENT_KINDS = ['charge', 'refund', 'deposit_refund', 'payout'];
export const PAYMENT_STATUSES = ['created', 'success', 'failed'];

const paymentSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: PAYMENT_KINDS, required: true },
    bookingId: { type: ObjectId, ref: 'Booking', index: true },
    bookingIds: [{ type: ObjectId, ref: 'Booking' }],
    userId: { type: ObjectId, ref: 'User' },
    vendorId: { type: ObjectId, ref: 'Vendor' },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    razorpayId: { type: String },
    razorpayOrderId: { type: String, index: true },
    razorpayPaymentId: String,
    status: { type: String, enum: PAYMENT_STATUSES, default: 'created' },
    stage: { type: String, enum: ['full', 'advance', 'balance', 'final', 'protection'], default: 'full' },
    note: String,
    releasedBy: { type: ObjectId, ref: 'User' },
    raw: { type: mongoose.Schema.Types.Mixed },
  },
  schemaOptions(),
);

paymentSchema.index({ razorpayId: 1 }, { unique: true, sparse: true });
paymentSchema.index({ bookingIds: 1 });

export const Payment = mongoose.model('Payment', paymentSchema);
