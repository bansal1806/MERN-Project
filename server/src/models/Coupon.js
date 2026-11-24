import mongoose from 'mongoose';
import { schemaOptions } from './common.js';

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: String,
    type: { type: String, enum: ['percent', 'flat'], required: true },
    value: { type: Number, required: true, min: 0 },
    maxDiscount: { type: Number, min: 0 },
    minOrder: { type: Number, default: 0, min: 0 },
    validFrom: Date,
    validTo: Date,
    usageLimit: { type: Number, min: 1 },
    perUserLimit: { type: Number, default: 1, min: 1 },
    usedCount: { type: Number, default: 0 },
    usedBy: [{ userId: mongoose.Schema.Types.ObjectId, at: Date, _id: false }],
    isActive: { type: Boolean, default: true },
  },
  schemaOptions(),
);

export const Coupon = mongoose.model('Coupon', couponSchema);
