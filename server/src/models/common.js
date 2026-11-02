import mongoose from 'mongoose';

export const pointSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['Point'], default: 'Point', required: true },
    coordinates: {
      type: [Number],
      required: true,
      validate: { validator: (v) => v.length === 2, message: 'coordinates must be [lng, lat]' },
    },
  },
  { _id: false },
);

export function schemaOptions(extra = {}) {
  return {
    timestamps: true,
    toJSON: { virtuals: true, versionKey: false },
    toObject: { virtuals: true },
    ...extra,
  };
}
