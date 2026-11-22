import mongoose from 'mongoose';
import { schemaOptions } from './common.js';

export const ORGANISATION_TYPES = ['college', 'society', 'company', 'planner'];

const organisationSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ORGANISATION_TYPES, required: true },
    gstin: String,
    billingAddress: String,
    billingEmail: { type: String, lowercase: true, trim: true },
  },
  schemaOptions(),
);

export const Organisation = mongoose.model('Organisation', organisationSchema);
