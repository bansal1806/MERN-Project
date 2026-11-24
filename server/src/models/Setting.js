import mongoose from 'mongoose';

const settingSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'platform' },
    values: { type: mongoose.Schema.Types.Mixed, default: {} },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, versionKey: false },
);

export const Setting = mongoose.model('Setting', settingSchema);
