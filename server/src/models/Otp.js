import mongoose from 'mongoose';

const otpSchema = new mongoose.Schema({
  phone: { type: String, required: true, index: true },
  codeHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
  usedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now, expires: 3600 },
});

export const Otp = mongoose.model('Otp', otpSchema);
