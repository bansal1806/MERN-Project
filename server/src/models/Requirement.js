import mongoose from 'mongoose';
import { pointSchema, schemaOptions } from './common.js';

const { ObjectId } = mongoose.Schema.Types;

const requirementSchema = new mongoose.Schema(
  {
    postedBy: { type: ObjectId, ref: 'User', required: true },
    organisationId: { type: ObjectId, ref: 'Organisation' },
    eventType: { type: String, required: true, trim: true },
    eventDate: { type: Date, required: true },
    endDate: Date,
    guests: { type: Number, min: 1 },
    budgetMin: { type: Number, min: 0 },
    budgetMax: { type: Number, min: 0 },
    categories: [{ type: ObjectId, ref: 'Category' }],
    details: { type: String, default: '' },
    address: String,
    location: { type: pointSchema, required: true },
    status: { type: String, enum: ['open', 'closed', 'awarded'], default: 'open' },
    expiresAt: { type: Date, required: true },
  },
  schemaOptions(),
);

requirementSchema.index({ location: '2dsphere' });
requirementSchema.index({ status: 1, eventDate: 1 });

export const Requirement = mongoose.model('Requirement', requirementSchema);
