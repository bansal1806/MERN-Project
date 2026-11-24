import mongoose from 'mongoose';
import { schemaOptions } from './common.js';

const cartItemSchema = new mongoose.Schema(
  {
    listingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true },
    qty: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const cartSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    items: [cartItemSchema],
    startDate: Date,
    endDate: Date,
    fulfilment: {
      delivery: { type: Boolean, default: true },
      setup: { type: Boolean, default: false },
    },
    protection: { type: Boolean, default: true },
    eventAddressId: mongoose.Schema.Types.ObjectId,
    couponCode: String,
    useCredit: { type: Boolean, default: false },
  },
  schemaOptions(),
);

export const Cart = mongoose.model('Cart', cartSchema);
