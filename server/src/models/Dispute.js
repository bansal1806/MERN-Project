import mongoose from 'mongoose';
import { schemaOptions } from './common.js';

const { ObjectId } = mongoose.Schema.Types;

export const DISPUTE_REASONS = ['damage', 'missing_item', 'no_show', 'quality'];

const responseSchema = new mongoose.Schema(
  {
    by: { type: ObjectId, ref: 'User' },
    role: String,
    message: String,
    files: [String],
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const disputeSchema = new mongoose.Schema(
  {
    bookingId: { type: ObjectId, ref: 'Booking', required: true, unique: true },
    raisedBy: { type: ObjectId, ref: 'User', required: true },
    raisedByRole: { type: String, enum: ['customer', 'vendor'], required: true },
    reason: { type: String, enum: DISPUTE_REASONS, required: true },
    claimAmount: { type: Number, default: 0 },
    evidence: [String],
    responses: [responseSchema],
    decision: {
      customerShare: Number,
      vendorShare: Number,
      note: String,
      decidedBy: { type: ObjectId, ref: 'User' },
      at: Date,
    },
    status: { type: String, enum: ['open', 'resolved'], default: 'open', index: true },
  },
  schemaOptions(),
);

export const Dispute = mongoose.model('Dispute', disputeSchema);
