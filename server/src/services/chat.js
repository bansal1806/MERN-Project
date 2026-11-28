import mongoose from 'mongoose';
import { Booking, Message, Quote, Requirement, Vendor } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { emitToRoom } from '../sockets/index.js';
import { bookingRole, CONTACT_VISIBLE_STATUSES } from './access.js';
import { notify } from './notify.js';

const PHONE = /(?:\+?91[\s-]*)?(?:\d[\s-]*){10}\b/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/g;
const MASK = '[hidden until the booking is confirmed]';
export const CHAT_LIMIT = { messages: 20, windowMs: 60 * 1000 };
const recentSends = new Map();

function assertChatRate(userId, now = Date.now()) {
  const key = String(userId);
  const since = now - CHAT_LIMIT.windowMs;
  const times = (recentSends.get(key) ?? []).filter((t) => t > since);
  if (times.length >= CHAT_LIMIT.messages) {
    throw new AppError(429, 'CHAT_RATE_LIMITED', 'You are sending messages too fast, wait a minute');
  }
  times.push(now);
  recentSends.set(key, times);
  if (recentSends.size > 5000) recentSends.clear();
}

export function maskContacts(text) {
  const masked = text.replace(PHONE, (m) => (m.replace(/\D/g, '').length >= 10 ? MASK : m)).replace(EMAIL, MASK);
  return { body: masked, masked: masked !== text };
}

async function quoteParties(quote) {
  const [requirement, vendor] = await Promise.all([
    Requirement.findById(quote.requirementId).select('postedBy'),
    Vendor.findById(quote.vendorId).select('userId'),
  ]);
  return { customerId: requirement?.postedBy, vendorUserId: vendor?.userId };
}

export async function canAccessThread(user, threadId) {
  if (!mongoose.isValidObjectId(threadId)) throw new AppError(404, 'THREAD_NOT_FOUND', 'Conversation not found');

  const booking = await Booking.findById(threadId);
  if (booking) {
    const role = await bookingRole(user, booking);
    if (!role) throw new AppError(404, 'THREAD_NOT_FOUND', 'Conversation not found');
    const vendor = await Vendor.findById(booking.vendorId).select('userId');
    return {
      threadType: 'booking',
      role,
      participants: [booking.customerId, vendor?.userId].filter(Boolean),
      contactsVisible: CONTACT_VISIBLE_STATUSES.includes(booking.status),
    };
  }

  const quote = await Quote.findById(threadId);
  if (quote) {
    const { customerId, vendorUserId } = await quoteParties(quote);
    const role = customerId?.equals(user._id)
      ? 'customer'
      : vendorUserId?.equals(user._id)
        ? 'vendor'
        : user.role === 'admin'
          ? 'admin'
          : null;
    if (!role) throw new AppError(404, 'THREAD_NOT_FOUND', 'Conversation not found');
    let contactsVisible = false;
    if (quote.bookingId) {
      const linked = await Booking.findById(quote.bookingId).select('status');
      contactsVisible = CONTACT_VISIBLE_STATUSES.includes(linked?.status);
    }
    return { threadType: 'quote', role, participants: [customerId, vendorUserId].filter(Boolean), contactsVisible };
  }

  throw new AppError(404, 'THREAD_NOT_FOUND', 'Conversation not found');
}

export async function listMessages(user, threadId, { before, limit = 50 } = {}) {
  await canAccessThread(user, threadId);
  const filter = { threadId };
  if (before) filter.createdAt = { $lt: before };
  const rows = await Message.find(filter).sort({ createdAt: -1 }).limit(limit);
  return rows.reverse();
}

export async function sendMessage(user, threadId, rawBody) {
  const text = String(rawBody ?? '').trim();
  if (!text) throw new AppError(400, 'VALIDATION_ERROR', 'Message cannot be empty');
  if (text.length > 2000) throw new AppError(400, 'VALIDATION_ERROR', 'Message is too long');

  const thread = await canAccessThread(user, threadId);
  assertChatRate(user._id);
  const { body, masked } = thread.contactsVisible ? { body: text, masked: false } : maskContacts(text);
  const message = await Message.create({
    threadId,
    threadType: thread.threadType,
    senderId: user._id,
    senderRole: thread.role,
    body,
    masked,
  });
  const json = message.toJSON();
  emitToRoom(`thread:${threadId}`, 'message:new', json);

  const [customerId] = thread.participants;
  for (const participant of thread.participants) {
    if (participant.equals(user._id)) continue;
    const isCustomer = participant.equals(customerId);
    const path = thread.threadType === 'booking' ? `/bookings/${threadId}` : `/quotes/${threadId}`;
    await notify(participant, {
      type: 'message',
      title: `New message from ${user.name}`,
      body: body.slice(0, 120),
      link: isCustomer ? (thread.threadType === 'booking' ? path : '/quotes') : `/vendor${path}`,
      data: { threadId },
    });
  }
  return json;
}
