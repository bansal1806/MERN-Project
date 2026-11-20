import mongoose from 'mongoose';
import { pointSchema, schemaOptions } from './common.js';

export const ROLES = ['customer', 'organiser', 'vendor', 'admin'];

const addressSchema = new mongoose.Schema({
  label: { type: String, trim: true, default: 'Home' },
  line1: { type: String, required: true, trim: true },
  city: { type: String, trim: true, default: 'Jaipur' },
  pincode: { type: String, trim: true },
  location: { type: pointSchema, default: undefined },
}, { toJSON: { virtuals: true } });

const userSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, default: '' },
    phone: { type: String },
    email: { type: String, trim: true, lowercase: true },
    passwordHash: { type: String, select: false },
    avatarUrl: String,
    roles: { type: [{ type: String, enum: ROLES }], default: ['customer'] },
    addresses: [addressSchema],
    isBlocked: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'deleted'], default: 'active' },
    consentAt: Date,
    deletionRequestedAt: Date,
  },
  schemaOptions(),
);

userSchema.index({ phone: 1 }, { unique: true, sparse: true });
userSchema.index({ email: 1 }, { unique: true, sparse: true });

userSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (doc, ret) => {
    delete ret.passwordHash;
    return ret;
  },
});

export const User = mongoose.model('User', userSchema);
