import mongoose from 'mongoose';
import { pointSchema, schemaOptions } from './common.js';

export const ROLES = ['customer', 'vendor', 'admin'];

const addressSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, default: 'Home' },
    line1: { type: String, required: true, trim: true },
    city: { type: String, trim: true, default: 'Jaipur' },
    pincode: { type: String, trim: true },
    location: { type: pointSchema, default: undefined },
  },
  { toJSON: { virtuals: true } },
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email'],
    },
    passwordHash: { type: String, required: true, select: false },
    phone: String,
    avatarUrl: String,
    role: { type: String, enum: ROLES, default: 'customer' },
    organisationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organisation' },
    addresses: [addressSchema],
    creditBalance: { type: Number, default: 0, min: 0 },
    isBlocked: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'deleted'], default: 'active' },
    mustChangePassword: { type: Boolean, default: false },
    consentAt: Date,
    deletionRequestedAt: Date,
  },
  schemaOptions(),
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ phone: 1 }, { unique: true, sparse: true });

userSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (doc, ret) => {
    delete ret.passwordHash;
    return ret;
  },
});

export const User = mongoose.model('User', userSchema);
