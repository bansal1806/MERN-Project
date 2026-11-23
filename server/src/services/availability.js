import { Booking, AvailabilityBlock } from '../models/index.js';
import { settings } from '../config/settings.js';
import { AppError } from '../utils/AppError.js';
import { toDay, addDays, eachDay, isoDay } from '../utils/dates.js';

export const RESERVING_STATUSES = ['confirmed', 'delivered', 'in_use', 'returned'];

export async function getAvailability(listing, startDate, endDate, { session = null, excludeBookingId } = {}) {
  const buffer = settings.bufferDays;
  const from = toDay(startDate);
  const to = addDays(endDate, buffer);
  const capacity = listing.quantity ?? 1;

  const bookingFilter = {
    'items.listingId': listing._id,
    status: { $in: RESERVING_STATUSES },
    startDate: { $lte: to },
    endDate: { $gte: addDays(from, -buffer) },
  };
  if (excludeBookingId) bookingFilter._id = { $ne: excludeBookingId };

  const [bookings, blocks] = await Promise.all([
    Booking.find(bookingFilter).select('items startDate endDate').session(session),
    AvailabilityBlock.find({ listingId: listing._id, date: { $gte: from, $lte: to } }).session(session),
  ]);

  return eachDay(from, to).map((date) => {
    const time = date.getTime();
    const booked = bookings
      .filter((b) => toDay(b.startDate).getTime() <= time && addDays(b.endDate, buffer).getTime() >= time)
      .reduce(
        (total, b) => total + b.items.filter((i) => i.listingId.equals(listing._id)).reduce((s, i) => s + i.qty, 0),
        0,
      );
    const blocked = blocks
      .filter((b) => toDay(b.date).getTime() === time)
      .reduce((total, b) => total + (b.qty ?? capacity), 0);
    return { date: isoDay(date), booked, blocked, free: Math.max(0, capacity - booked - blocked) };
  });
}

export async function assertAvailable(listing, qty, startDate, endDate, options) {
  const days = await getAvailability(listing, startDate, endDate, options);
  const short = days.find((d) => d.free < qty);
  if (short) {
    throw new AppError(
      409,
      'BOOKING_UNAVAILABLE',
      `${listing.title}: only ${short.free} available on ${short.date}, you asked for ${qty}`,
    );
  }
}
