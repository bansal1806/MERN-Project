import mongoose from 'mongoose';
import { schemaOptions } from './common.js';

const { ObjectId } = mongoose.Schema.Types;

export const QUOTE_STATUSES = ['sent', 'countered', 'accepted', 'rejected', 'expired'];

const roundSchema = new mongoose.Schema(
  {
    by: { type: String, enum: ['vendor', 'customer'], required: true },
    amount: { type: Number, required: true, min: 0 },
    message: String,
    agreed: Boolean,
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const quoteSchema = new mongoose.Schema(
  {
    requirementId: { type: ObjectId, ref: 'Requirement', required: true },
    vendorId: { type: ObjectId, ref: 'Vendor', required: true },
    listingId: { type: ObjectId, ref: 'Listing' },
    rounds: [roundSchema],
    finalAmount: Number,
    status: { type: String, enum: QUOTE_STATUSES, default: 'sent' },
    bookingId: { type: ObjectId, ref: 'Booking' },
  },
  schemaOptions(),
);

quoteSchema.index({ requirementId: 1, vendorId: 1 }, { unique: true });

export const Quote = mongoose.model('Quote', quoteSchema);
