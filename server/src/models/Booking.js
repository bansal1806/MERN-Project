import mongoose from 'mongoose';
import { pointSchema, schemaOptions } from './common.js';
import { publish } from '../utils/events.js';

export const BOOKING_STATUSES = [
  'pending_vendor',
  'awaiting_payment',
  'confirmed',
  'delivered',
  'in_use',
  'returned',
  'completed',
  'disputed',
  'cancelled',
  'refunded',
];

const { ObjectId } = mongoose.Schema.Types;

const bookingItemSchema = new mongoose.Schema(
  {
    listingId: { type: ObjectId, ref: 'Listing' },
    titleSnapshot: String,
    image: String,
    qty: Number,
    pricePerDay: Number,
    days: Number,
    deposit: Number,
    lineTotal: Number,
  },
  { _id: false },
);

const statusEntrySchema = new mongoose.Schema(
  { status: String, at: Date, by: { type: ObjectId, ref: 'User' }, note: String },
  { _id: false },
);

const claimItemSchema = new mongoose.Schema(
  { listingId: ObjectId, title: String, level: String, qty: Number, amount: Number },
  { _id: false },
);

const amountFields = [
  'rent',
  'deliveryFee',
  'setupFee',
  'protectionFee',
  'convenienceFee',
  'gst',
  'deposit',
  'discount',
  'creditUsed',
  'total',
  'payNow',
  'commission',
  'gatewayFee',
  'vendorPayout',
  'advancePayout',
  'protectionPayout',
];

const bookingSchema = new mongoose.Schema(
  {
    bookingNo: { type: String, required: true, unique: true },
    customerId: { type: ObjectId, ref: 'User', required: true },
    organisationId: { type: ObjectId, ref: 'Organisation' },
    vendorId: { type: ObjectId, ref: 'Vendor', required: true },
    source: { type: String, enum: ['cart', 'quote'], default: 'cart' },
    quoteId: { type: ObjectId, ref: 'Quote' },
    items: [bookingItemSchema],
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    eventAddress: { label: String, line1: String, city: String, pincode: String },
    eventLocation: { type: pointSchema, default: undefined },
    fulfilment: { delivery: Boolean, setup: Boolean, slot: String },
    protection: { type: Boolean, default: false },
    couponCode: String,
    repeatCustomer: { type: Boolean, default: false },
    amounts: Object.fromEntries(amountFields.map((f) => [f, { type: Number, default: 0 }])),
    status: { type: String, enum: BOOKING_STATUSES, default: 'pending_vendor' },
    handover: {
      deliveryPhotos: [String],
      deliveredAt: Date,
      customerConfirmedAt: Date,
      returnPhotos: [String],
      returnedAt: Date,
      condition: { type: String, enum: ['good', 'damaged', null], default: null },
      conditionAt: Date,
    },
    damageClaim: {
      amount: Number,
      items: [claimItemSchema],
      photos: [String],
      note: String,
      status: { type: String, enum: ['pending', 'accepted', 'disputed', null], default: null },
      raisedAt: Date,
      respondBy: Date,
      respondedAt: Date,
      autoAccepted: Boolean,
    },
    payment: {
      orderId: String,
      paymentId: String,
      paidAt: Date,
      paidAmount: { type: Number, default: 0 },
      balanceOrderId: String,
      balancePaymentId: String,
      balancePaidAt: Date,
    },
    depositRefund: { amount: Number, refundedAt: Date },
    payoutAt: Date,
    opsCheck: { required: { type: Boolean, default: false }, doneAt: Date, doneBy: ObjectId, note: String },
    reminders: { deliverySentAt: Date, pickupSentAt: Date },
    cancellation: {
      by: { type: String, enum: ['customer', 'vendor', 'system', 'admin'] },
      reason: String,
      at: Date,
      refundAmount: Number,
      vendorAmount: Number,
      creditAmount: Number,
    },
    statusHistory: [statusEntrySchema],
  },
  schemaOptions(),
);

bookingSchema.index({ vendorId: 1, status: 1 });
bookingSchema.index({ customerId: 1, createdAt: -1 });
bookingSchema.index({ 'items.listingId': 1, startDate: 1, endDate: 1 });

bookingSchema.pre('save', function markStatusChange() {
  this.$locals.statusChanged = this.isNew || this.isModified('status');
});

bookingSchema.post('save', function announceStatusChange(doc) {
  if (doc.$locals.statusChanged) publish(doc, 'booking:status', doc);
});

export const Booking = mongoose.model('Booking', bookingSchema);
