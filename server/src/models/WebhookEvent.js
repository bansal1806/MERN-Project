import mongoose from 'mongoose';

const webhookEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true },
    event: { type: String, required: true },
    payload: { type: mongoose.Schema.Types.Mixed },
    result: String,
  },
  { timestamps: true },
);

export const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema, 'webhook_events');
