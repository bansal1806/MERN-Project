import mongoose from 'mongoose';
import { pointSchema, schemaOptions } from './common.js';

export const VENDOR_TYPES = ['decor', 'tent', 'catering', 'accommodation', 'decorator', 'sound_light', 'event_team'];
export const VENDOR_STATUSES = ['pending', 'approved', 'rejected', 'suspended'];
export const KYC_KINDS = ['aadhaar', 'pan', 'gst', 'shop_license', 'shop_photo'];

export function requiredKycKinds(vendor) {
  return ['aadhaar', 'pan', 'shop_photo', ...(vendor.gstin ? ['gst'] : [])];
}

export function kycProblems(vendor) {
  const problems = [];
  if (!vendor.address || !vendor.location || !vendor.vendorType?.length)
    problems.push('address, map location and vendor type');
  for (const kind of requiredKycKinds(vendor)) {
    const doc = vendor.kycDocs.find((d) => d.kind === kind);
    if (!doc) problems.push(`${kind} document`);
    else if (!doc.verified) problems.push(`${kind} verification`);
  }
  if (!vendor.payout?.upiId && !vendor.payout?.bankLast4) problems.push('UPI ID or bank account');
  return problems;
}

const kycDocSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: KYC_KINDS, required: true },
    verifiedAt: Date,
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: String,
    fileKey: { type: String, required: true },
    verified: { type: Boolean, default: false },
  },
  { _id: false },
);

const vendorSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    businessName: { type: String, required: true, trim: true },
    vendorType: { type: [{ type: String, enum: VENDOR_TYPES }], default: [] },
    description: { type: String, default: '' },
    logoUrl: String,
    gstin: String,
    panMasked: String,
    kycDocs: [kycDocSchema],
    payout: {
      razorpayAccountId: String,
      upiId: String,
      bankLast4: String,
    },
    address: String,
    location: { type: pointSchema, default: undefined },
    serviceRadiusKm: { type: Number, default: 15 },
    status: { type: String, enum: VENDOR_STATUSES, default: 'pending' },
    statusReason: String,
    plan: { type: String, enum: ['free', 'pro', 'premium'], default: 'free' },
    commissionRate: { type: Number, default: 0.12 },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    strikes: [{ at: Date, bookingId: mongoose.Schema.Types.ObjectId, _id: false }],
    flaggedForReview: { type: Boolean, default: false },
    flaggedReason: String,
  },
  schemaOptions(),
);

vendorSchema.index({ location: '2dsphere' });
vendorSchema.index({ status: 1 });

export const Vendor = mongoose.model('Vendor', vendorSchema);
