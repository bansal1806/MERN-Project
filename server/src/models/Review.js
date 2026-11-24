import mongoose from 'mongoose';
import { schemaOptions } from './common.js';

const { ObjectId } = mongoose.Schema.Types;

const reviewSchema = new mongoose.Schema(
  {
    bookingId: { type: ObjectId, ref: 'Booking', required: true, unique: true },
    customerId: { type: ObjectId, ref: 'User', required: true },
    vendorId: { type: ObjectId, ref: 'Vendor', required: true },
    listingIds: [{ type: ObjectId, ref: 'Listing' }],
    rating: { type: Number, required: true, min: 1, max: 5 },
    text: { type: String, default: '', maxlength: 2000 },
  },
  schemaOptions(),
);

reviewSchema.index({ listingIds: 1 });
reviewSchema.index({ vendorId: 1, createdAt: -1 });

export const Review = mongoose.model('Review', reviewSchema);
