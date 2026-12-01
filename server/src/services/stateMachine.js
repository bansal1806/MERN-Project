import { AppError } from '../utils/AppError.js';

export const TRANSITIONS = {
  awaiting_payment: ['pending_vendor', 'confirmed', 'cancelled'],
  pending_vendor: ['confirmed', 'cancelled'],
  confirmed: ['delivered', 'cancelled', 'disputed'],
  delivered: ['in_use', 'returned', 'disputed'],
  in_use: ['returned', 'disputed', 'completed'],
  returned: ['completed', 'disputed'],
  disputed: ['completed', 'cancelled'],
  completed: [],
  cancelled: ['refunded'],
  refunded: [],
};

export async function saveFromStatus(booking, status, options) {
  booking.$where = { status };
  await booking.save(options);
  booking.$where = undefined;
}

export function transition(booking, to, by, note) {
  if (!TRANSITIONS[booking.status]?.includes(to)) {
    throw new AppError(409, 'INVALID_STATUS_TRANSITION', `Cannot move a booking from ${booking.status} to ${to}`);
  }
  booking.status = to;
  booking.statusHistory.push({ status: to, at: new Date(), by, note });
}
