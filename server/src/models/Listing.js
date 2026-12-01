import mongoose from 'mongoose';
import { pointSchema, schemaOptions } from './common.js';

export const LISTING_STATUSES = ['draft', 'pending_review', 'active', 'paused', 'rejected'];
export const PRICE_UNITS = ['per_event', 'per_plate', 'per_night', 'per_hour'];

const imageSchema = new mongoose.Schema({ url: { type: String, required: true }, publicId: String }, { _id: false });

const bulkTierSchema = new mongoose.Schema(
  { minQty: { type: Number, required: true }, pricePerDay: { type: Number, required: true } },
  { _id: false },
);

const packageSchema = new mongoose.Schema(
  { name: { type: String, required: true }, price: { type: Number, required: true }, includes: [String] },
  { _id: false },
);

const listingSchema = new mongoose.Schema(
  {
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    type: { type: String, enum: ['rental', 'service'], required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    tags: [String],
    images: {
      type: [imageSchema],
      validate: { validator: (v) => v.length <= 8, message: 'Up to 8 photos allowed' },
    },
    quantity: Number,
    pricePerDay: Number,
    depositPerUnit: { type: Number, default: 0 },
    minDays: { type: Number, default: 1 },
    maxDays: { type: Number, default: 30 },
    bulkPricing: [bulkTierSchema],
    delivery: {
      available: { type: Boolean, default: false },
      feePerKm: { type: Number, default: 0 },
      baseFee: { type: Number, default: 0 },
    },
    setup: {
      available: { type: Boolean, default: false },
      fee: { type: Number, default: 0 },
    },
    damageChart: { minor: Number, major: Number, totalLoss: Number },
    priceFrom: Number,
    priceTo: Number,
    priceUnit: { type: String, enum: PRICE_UNITS },
    capacity: { min: Number, max: Number },
    packages: [packageSchema],
    attributes: { type: mongoose.Schema.Types.Mixed, default: {} },
    location: { type: pointSchema, required: true },
    status: { type: String, enum: LISTING_STATUSES, default: 'pending_review' },
    statusReason: String,
    pausedBy: { type: String, enum: ['vendor', 'admin', 'system'] },
    approvedAt: Date,
    isFeatured: { type: Boolean, default: false },
    featuredUntil: Date,
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    lockVersion: { type: Number, default: 0 },
  },
  schemaOptions(),
);

listingSchema.index({ location: '2dsphere' });
listingSchema.index({ categoryId: 1, status: 1 });
listingSchema.index({ title: 'text', tags: 'text' });

export const Listing = mongoose.model('Listing', listingSchema);
