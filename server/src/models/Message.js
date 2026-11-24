import mongoose from 'mongoose';
import { schemaOptions } from './common.js';

const messageSchema = new mongoose.Schema(
  {
    threadId: { type: mongoose.Schema.Types.ObjectId, required: true },
    threadType: { type: String, enum: ['booking', 'quote'], required: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    senderRole: { type: String, enum: ['customer', 'vendor', 'admin'] },
    body: { type: String, required: true, maxlength: 2000 },
    masked: { type: Boolean, default: false },
  },
  schemaOptions(),
);

messageSchema.index({ threadId: 1, createdAt: 1 });

export const Message = mongoose.model('Message', messageSchema);
