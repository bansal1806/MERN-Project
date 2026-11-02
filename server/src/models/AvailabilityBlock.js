import mongoose from 'mongoose';

const availabilityBlockSchema = new mongoose.Schema(
  {
    listingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true },
    date: { type: Date, required: true },
    qty: { type: Number, default: null },
    reason: String,
  },
  { timestamps: true },
);

availabilityBlockSchema.index({ listingId: 1, date: 1 });

export const AvailabilityBlock = mongoose.model('AvailabilityBlock', availabilityBlockSchema, 'availability_blocks');
