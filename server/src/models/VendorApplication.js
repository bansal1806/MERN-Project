import mongoose from 'mongoose';
import { schemaOptions } from './common.js';
import { VENDOR_TYPES } from './Vendor.js';

export const APPLICATION_STATUSES = ['new', 'contacted', 'account_created', 'rejected'];
export const OPEN_APPLICATION_STATUSES = ['new', 'contacted'];

const vendorApplicationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    businessName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true },
    vendorType: [{ type: String, enum: VENDOR_TYPES }],
    address: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    consentAt: { type: Date, required: true },
    status: { type: String, enum: APPLICATION_STATUSES, default: 'new' },
    adminNote: String,
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  schemaOptions(),
);

vendorApplicationSchema.index({ status: 1, createdAt: -1 });
vendorApplicationSchema.index({ userId: 1 });
vendorApplicationSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { status: { $in: OPEN_APPLICATION_STATUSES } } },
);

export const VendorApplication = mongoose.model('VendorApplication', vendorApplicationSchema);
