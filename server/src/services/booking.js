import { Booking, Cart, Counter, Dispute, Listing, Vendor } from '../models/index.js';
import { settings } from '../config/settings.js';
import { ApiError } from '../utils/ApiError.js';
import { toDay, DAY, HOUR } from '../utils/dates.js';
import { runInTransaction } from '../utils/transaction.js';
import { priceBooking } from './pricing.js';
import { assertAvailable } from './availability.js';
import { computeCancellation } from './cancellation.js';
import { bookingRole } from './access.js';

const TRANSITIONS = {
  pending_vendor: ['confirmed', 'cancelled'],
  awaiting_payment: ['confirmed', 'cancelled'],
  confirmed: ['delivered', 'cancelled'],
  delivered: ['in_use', 'returned', 'disputed'],
  in_use: ['returned', 'disputed'],
  returned: ['completed', 'disputed'],
  disputed: ['completed'],
  completed: [],
  cancelled: ['refunded'],
  refunded: [],
};

export function transition(booking, to, by, note) {
  if (!TRANSITIONS[booking.status]?.includes(to)) {
    throw new ApiError(409, 'INVALID_STATUS_TRANSITION', `Cannot move a booking from ${booking.status} to ${to}`);
  }
  booking.status = to;
  booking.statusHistory.push({ status: to, at: new Date(), by, note });
}

async function nextBookingNo(session) {
  const year = new Date().getUTCFullYear();
  const counter = await Counter.findOneAndUpdate(
    { _id: `booking-${year}` },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', session },
  );
  return `UR-${year}-${String(counter.seq).padStart(6, '0')}`;
}

async function findVendorBooking(vendor, bookingId, session = null) {
  const booking = await Booking.findOne({ _id: bookingId, vendorId: vendor._id }).session(session);
  if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  return booking;
}

async function lockListing(listingId, session) {
  await Listing.updateOne({ _id: listingId }, { $inc: { lockVersion: 1 } }, { session });
}

export async function checkout(user, input) {
  const cart = await Cart.findOne({ userId: user._id });
  if (!cart?.items.length) throw new ApiError(400, 'CART_EMPTY', 'Your cart is empty');

  const rawStart = input.startDate ?? cart.startDate;
  const rawEnd = input.endDate ?? cart.endDate;
  if (!rawStart || !rawEnd) throw new ApiError(400, 'DATES_REQUIRED', 'Choose your event dates');
  const startDate = toDay(rawStart);
  const endDate = toDay(rawEnd);
  if (startDate < toDay(new Date())) throw new ApiError(400, 'INVALID_DATES', 'Start date is in the past');

  const addressId = input.eventAddressId ?? cart.eventAddressId;
  const address = addressId && user.addresses.id(addressId);
  if (!address) throw new ApiError(400, 'ADDRESS_REQUIRED', 'Choose an event address from your profile');

  const fulfilment = input.fulfilment ?? cart.fulfilment;
  const protection = input.protection ?? cart.protection;

  return runInTransaction(async (session) => {
    const listings = await Listing.find({
      _id: { $in: cart.items.map((i) => i.listingId) },
      status: 'active',
      type: 'rental',
    }).session(session);
    const byId = new Map(listings.map((l) => [l.id, l]));

    const groups = new Map();
    for (const item of cart.items) {
      const listing = byId.get(String(item.listingId));
      if (!listing) throw new ApiError(409, 'LISTING_UNAVAILABLE', 'An item in your cart is no longer available');
      await assertAvailable(listing, item.qty, startDate, endDate, { session });
      const key = String(listing.vendorId);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ listing, qty: item.qty });
    }

    const created = [];
    for (const [vendorId, lines] of groups) {
      const vendor = await Vendor.findById(vendorId).session(session);
      if (vendor?.status !== 'approved') {
        throw new ApiError(409, 'VENDOR_UNAVAILABLE', 'A vendor in your cart is not taking bookings right now');
      }
      const priced = priceBooking({
        lines,
        startDate,
        endDate,
        fulfilment,
        protection,
        commissionRate: vendor.commissionRate,
      });
      const [booking] = await Booking.create(
        [
          {
            bookingNo: await nextBookingNo(session),
            customerId: user._id,
            vendorId,
            items: priced.items,
            startDate,
            endDate,
            eventAddress: {
              label: address.label,
              line1: address.line1,
              city: address.city,
              pincode: address.pincode,
            },
            eventLocation: address.location
              ? { type: 'Point', coordinates: [...address.location.coordinates] }
              : undefined,
            fulfilment: priced.fulfilment,
            protection: priced.protection,
            amounts: priced.amounts,
            status: 'pending_vendor',
            statusHistory: [{ status: 'pending_vendor', at: new Date(), by: user._id, note: 'Booking requested' }],
          },
        ],
        { session },
      );
      created.push(booking);
    }

    cart.items = [];
    await cart.save({ session });
    return created;
  });
}

export async function acceptBooking(vendor, bookingId, user) {
  return runInTransaction(async (session) => {
    const booking = await findVendorBooking(vendor, bookingId, session);
    if (booking.status !== 'pending_vendor') {
      throw new ApiError(409, 'INVALID_STATUS_TRANSITION', 'Only new booking requests can be accepted');
    }
    for (const item of booking.items) {
      await lockListing(item.listingId, session);
      const listing = await Listing.findById(item.listingId).session(session);
      await assertAvailable(listing, item.qty, booking.startDate, booking.endDate, {
        session,
        excludeBookingId: booking._id,
      });
    }
    transition(booking, 'confirmed', user._id, 'Accepted by vendor');
    await booking.save({ session });
    return booking;
  });
}

export async function rejectBooking(vendor, bookingId, user, reason) {
  const booking = await findVendorBooking(vendor, bookingId);
  if (booking.status !== 'pending_vendor') {
    throw new ApiError(409, 'INVALID_STATUS_TRANSITION', 'Only new booking requests can be rejected');
  }
  transition(booking, 'cancelled', user._id, `Rejected by vendor: ${reason}`);
  booking.cancellation = {
    by: 'vendor',
    reason,
    at: new Date(),
    refundAmount: booking.amounts.total,
    vendorAmount: 0,
    creditAmount: 0,
  };
  await booking.save();
  return booking;
}

export async function markDelivered(vendor, bookingId, user, photos) {
  const booking = await findVendorBooking(vendor, bookingId);
  transition(booking, 'delivered', user._id, 'Delivered with photos');
  booking.handover.deliveryPhotos = photos;
  booking.handover.deliveredAt = new Date();
  await booking.save();
  return booking;
}

export async function confirmDelivery(user, bookingId) {
  const booking = await Booking.findOne({ _id: bookingId, customerId: user._id });
  if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  transition(booking, 'in_use', user._id, 'Customer confirmed delivery');
  booking.handover.customerConfirmedAt = new Date();
  await booking.save();
  return booking;
}

export async function markReturned(vendor, bookingId, user, { photos, condition, claimAmount, note }) {
  return runInTransaction(async (session) => {
    const booking = await findVendorBooking(vendor, bookingId, session);
    transition(booking, 'returned', user._id, `Returned in ${condition} condition`);
    booking.handover.returnPhotos = photos;
    booking.handover.returnedAt = new Date();
    booking.handover.condition = condition;

    if (condition === 'damaged') {
      const maxClaim = booking.amounts.deposit + (booking.protection ? settings.protectionCover : 0);
      if (!claimAmount || claimAmount > maxClaim) {
        throw new ApiError(400, 'CLAIM_INVALID', `Claim must be between ₹1 and ₹${maxClaim / 100}`);
      }
      await Dispute.create(
        [
          {
            bookingId: booking._id,
            raisedBy: user._id,
            raisedByRole: 'vendor',
            reason: 'damage',
            claimAmount,
            evidence: photos,
            responses: note ? [{ by: user._id, role: 'vendor', message: note, files: [] }] : [],
          },
        ],
        { session },
      );
      transition(booking, 'disputed', user._id, 'Damage claim opened');
    }

    await booking.save({ session });
    return booking;
  });
}

async function addStrike(vendorId, bookingId) {
  const vendor = await Vendor.findById(vendorId);
  const since = Date.now() - settings.strikeWindowDays * DAY;
  vendor.strikes.push({ at: new Date(), bookingId });
  const recent = vendor.strikes.filter((s) => s.at.getTime() >= since).length;
  if (recent >= settings.strikesToSuspend) {
    vendor.status = 'suspended';
    vendor.statusReason = `${recent} cancellations in ${settings.strikeWindowDays} days`;
    await Listing.updateMany({ vendorId, status: 'active' }, { status: 'paused' });
  }
  await vendor.save();
}

export async function cancelBooking(user, bookingId, reason) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');

  const role = await bookingRole(user, booking);
  if (role !== 'customer' && role !== 'vendor') throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  if (!['pending_vendor', 'awaiting_payment', 'confirmed'].includes(booking.status)) {
    throw new ApiError(409, 'CANNOT_CANCEL', 'This booking can no longer be cancelled');
  }
  if (role === 'vendor' && booking.status === 'pending_vendor') {
    throw new ApiError(409, 'USE_REJECT', 'Reject the request instead of cancelling it');
  }

  const result = computeCancellation({ booking, by: role });
  transition(booking, 'cancelled', user._id, `Cancelled by ${role}: ${reason}`);
  booking.cancellation = { by: role, reason, at: new Date(), ...result };
  await booking.save();

  if (role === 'vendor') await addStrike(booking.vendorId, booking._id);
  return booking;
}

export async function autoCancelStale(now = new Date()) {
  const cutoff = new Date(now.getTime() - settings.vendorResponseHours * HOUR);
  const stale = await Booking.find({ status: 'pending_vendor', createdAt: { $lt: cutoff } });
  for (const booking of stale) {
    transition(booking, 'cancelled', null, 'Vendor did not respond in time');
    booking.cancellation = {
      by: 'system',
      reason: 'Vendor did not respond',
      at: now,
      ...computeCancellation({ booking, by: 'system' }),
    };
    await booking.save();
  }
  return stale.length;
}

export async function autoCompleteReturns(now = new Date()) {
  const cutoff = new Date(now.getTime() - settings.payoutDelayHours * HOUR);
  const ready = await Booking.find({
    status: 'returned',
    'handover.condition': 'good',
    'handover.returnedAt': { $lt: cutoff },
  });
  for (const booking of ready) {
    transition(booking, 'completed', null, 'Deposit refunded and payout released');
    booking.depositRefund = { amount: booking.amounts.deposit, refundedAt: now };
    booking.payoutAt = now;
    await booking.save();
  }
  return ready.length;
}
