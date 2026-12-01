import { Booking, Cart, Counter, Coupon, Dispute, Listing, Payment, User, Vendor } from '../models/index.js';
import { settings } from '../config/settings.js';
import { AppError } from '../utils/AppError.js';
import { toDay, DAY, HOUR, MINUTE } from '../utils/dates.js';
import { runInTransaction } from '../utils/transaction.js';
import { domainEvents } from '../utils/events.js';
import { priceBooking } from './pricing.js';
import { assertAvailable } from './availability.js';
import { computeCancellation } from './cancellation.js';
import { bookingRole } from './access.js';
import { saveFromStatus, transition } from './stateMachine.js';
import { bumpCatalog } from './cache.js';
import { notify } from './notify.js';
import { evaluateCoupon, redeemCoupon, splitAcross } from './coupon.js';
import {
  createOrderFor,
  markOrderPaid,
  queuePayout,
  refundBooking,
  returnCredit,
  stopUnpaidPayouts,
} from './payment.js';

export { transition };

const ACTIVE_STATUSES = ['confirmed', 'delivered', 'in_use', 'returned', 'disputed', 'completed'];

export async function nextBookingNo(session) {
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
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  return booking;
}

async function findCustomerBooking(user, bookingId) {
  const booking = await Booking.findOne({ _id: bookingId, customerId: user._id });
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  return booking;
}

async function lockListing(listingId, session) {
  await Listing.updateOne({ _id: listingId }, { $inc: { lockVersion: 1 } }, { session });
}

async function releaseCoupon(code, userId) {
  if (!code) return;
  await Coupon.updateOne({ code }, { $inc: { usedCount: -1 }, $pull: { usedBy: { userId } } });
}

export async function previewDiscounts(user, groupsAmounts, { couponCode, useCredit }) {
  const orderValue = groupsAmounts.reduce((sum, a) => sum + a.total - a.deposit, 0);
  let discount = 0;
  let coupon = null;
  if (couponCode) {
    const result = await evaluateCoupon(couponCode, user._id, orderValue);
    discount = result.discount;
    coupon = result.coupon;
  }
  const balance = useCredit ? (user.creditBalance ?? 0) : 0;
  const credit = Math.min(balance, orderValue - discount);
  return { coupon, discount, credit, orderValue };
}

export async function checkout(user, input) {
  const cart = await Cart.findOne({ userId: user._id });
  if (!cart?.items.length) throw new AppError(400, 'CART_EMPTY', 'Your cart is empty');

  const rawStart = input.startDate ?? cart.startDate;
  const rawEnd = input.endDate ?? cart.endDate;
  if (!rawStart || !rawEnd) throw new AppError(400, 'DATES_REQUIRED', 'Choose your event dates');
  const startDate = toDay(rawStart);
  const endDate = toDay(rawEnd);
  if (startDate < toDay(new Date())) throw new AppError(400, 'INVALID_DATES', 'Start date is in the past');

  const addressId = input.eventAddressId ?? cart.eventAddressId;
  const address = addressId && user.addresses.id(addressId);
  if (!address) throw new AppError(400, 'ADDRESS_REQUIRED', 'Choose an event address from your profile');

  const fulfilment = input.fulfilment ?? cart.fulfilment;
  const protection = input.protection ?? cart.protection;
  const couponCode = (input.couponCode ?? cart.couponCode)?.trim().toUpperCase() || undefined;
  const useCredit = input.useCredit ?? cart.useCredit ?? false;
  const originalItems = cart.items.map((i) => ({ listingId: i.listingId, qty: i.qty }));

  const { created, creditUsed } = await runInTransaction(async (session) => {
    const listings = await Listing.find({
      _id: { $in: cart.items.map((i) => i.listingId) },
      status: 'active',
      type: 'rental',
    }).session(session);
    const byId = new Map(listings.map((l) => [l.id, l]));

    const groups = new Map();
    for (const item of cart.items) {
      const listing = byId.get(String(item.listingId));
      if (!listing) throw new AppError(409, 'LISTING_UNAVAILABLE', 'An item in your cart is no longer available');
      await assertAvailable(listing, item.qty, startDate, endDate, { session });
      const key = String(listing.vendorId);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ listing, qty: item.qty });
    }

    const repeatCustomer = Boolean(
      await Booking.exists({ customerId: user._id, status: 'completed' }).session(session),
    );
    const priced = [];
    for (const [vendorId, lines] of groups) {
      const vendor = await Vendor.findById(vendorId).session(session);
      if (vendor?.status !== 'approved') {
        throw new AppError(409, 'VENDOR_UNAVAILABLE', 'A vendor in your cart is not taking bookings right now');
      }
      const repeatWithVendor = await Booking.exists({ customerId: user._id, vendorId, status: 'completed' }).session(
        session,
      );
      const commissionRate = repeatWithVendor
        ? Math.min(vendor.commissionRate, settings.repeatCommission)
        : vendor.commissionRate;
      priced.push({
        vendorId,
        ...priceBooking({ lines, startDate, endDate, fulfilment, protection, commissionRate }),
      });
    }

    const fresh = await User.findById(user._id).session(session);
    const { coupon, discount, credit } = await previewDiscounts(
      fresh,
      priced.map((p) => p.amounts),
      { couponCode, useCredit },
    );
    if (coupon) await redeemCoupon(coupon, user._id, session);
    if (credit > 0) {
      const res = await User.updateOne(
        { _id: user._id, creditBalance: { $gte: credit } },
        { $inc: { creditBalance: -credit } },
        { session },
      );
      if (!res.modifiedCount)
        throw new AppError(409, 'CREDIT_CHANGED', 'Your credit balance changed, please try again');
    }
    const capOf = (p) => p.amounts.total - p.amounts.deposit;
    const discountShares = splitAcross(priced, discount, capOf);
    const creditShares = splitAcross(priced, credit, (p, i) => capOf(p) - discountShares[i]);

    const bookings = [];
    for (const [i, p] of priced.entries()) {
      const amounts = { ...p.amounts, discount: discountShares[i], creditUsed: creditShares[i] };
      amounts.total -= amounts.discount + amounts.creditUsed;
      amounts.payNow = amounts.total;
      const [booking] = await Booking.create(
        [
          {
            bookingNo: await nextBookingNo(session),
            customerId: user._id,
            organisationId: user.organisationId,
            vendorId: p.vendorId,
            items: p.items,
            startDate,
            endDate,
            eventAddress: { label: address.label, line1: address.line1, city: address.city, pincode: address.pincode },
            eventLocation: address.location
              ? { type: 'Point', coordinates: [...address.location.coordinates] }
              : undefined,
            fulfilment: p.fulfilment,
            protection: p.protection,
            couponCode: coupon ? coupon.code : undefined,
            repeatCustomer,
            amounts,
            status: 'awaiting_payment',
            statusHistory: [{ status: 'awaiting_payment', at: new Date(), by: user._id, note: 'Checkout started' }],
          },
        ],
        { session },
      );
      bookings.push(booking);
    }

    cart.items = [];
    cart.couponCode = undefined;
    await cart.save({ session });
    return { created: bookings, creditUsed: credit };
  });

  const payable = created.reduce((sum, b) => sum + b.amounts.payNow, 0);
  try {
    if (payable === 0) {
      const orderId = `order_free_${created[0].bookingNo}`;
      await createFreeOrder(user, created, orderId);
      const paid = await markOrderPaid({ orderId, paymentId: `pay_free_${created[0].bookingNo}`, userId: user._id });
      return { bookings: paid.bookings.length ? paid.bookings : created, razorpayOrder: null };
    }
    const razorpayOrder = await createOrderFor(user, created);
    return { bookings: created, razorpayOrder };
  } catch (err) {
    for (const booking of created) {
      transition(booking, 'cancelled', user._id, 'Payment could not be started');
      booking.cancellation = { by: 'system', reason: 'Payment gateway error', at: new Date(), refundAmount: 0 };
      await booking.save();
    }
    await Cart.updateOne({ userId: user._id }, { items: originalItems, couponCode });
    if (creditUsed > 0) await User.updateOne({ _id: user._id }, { $inc: { creditBalance: creditUsed } });
    await releaseCoupon(couponCode, user._id);
    if (err instanceof AppError && err.statusCode < 500) throw err;
    throw new AppError(502, 'PAYMENT_GATEWAY_ERROR', 'Could not start the payment, please try again');
  }
}

async function createFreeOrder(user, bookings, orderId) {
  await Payment.create({
    kind: 'charge',
    bookingIds: bookings.map((b) => b._id),
    bookingId: bookings.length === 1 ? bookings[0]._id : undefined,
    userId: user._id,
    amount: 0,
    razorpayId: orderId,
    razorpayOrderId: orderId,
    status: 'created',
    note: 'Fully covered by coupon and credit',
  });
}

export async function payBalance(user, bookingId) {
  const booking = await findCustomerBooking(user, bookingId);
  if (booking.source !== 'quote') throw new AppError(409, 'NO_BALANCE', 'Only service bookings have a balance payment');
  if (!['confirmed', 'delivered', 'in_use'].includes(booking.status)) {
    throw new AppError(409, 'NO_BALANCE', 'This booking has no balance to pay right now');
  }
  return createOrderFor(user, [booking], { stage: 'balance' });
}

export async function acceptBooking(vendor, bookingId, user) {
  return runInTransaction(async (session) => {
    const booking = await findVendorBooking(vendor, bookingId, session);
    if (booking.status !== 'pending_vendor') {
      throw new AppError(409, 'INVALID_STATUS_TRANSITION', 'Only new booking requests can be accepted');
    }
    for (const item of booking.items) {
      if (!item.listingId) continue;
      await lockListing(item.listingId, session);
      const listing = await Listing.findById(item.listingId).session(session);
      await assertAvailable(listing, item.qty, booking.startDate, booking.endDate, {
        session,
        excludeBookingId: booking._id,
      });
    }
    const handled = await Booking.countDocuments({ vendorId: vendor._id, status: { $in: ACTIVE_STATUSES } }).session(
      session,
    );
    if (handled < settings.opsCheckFirstBookings) booking.opsCheck.required = true;
    transition(booking, 'confirmed', user._id, 'Accepted by vendor');
    await booking.save({ session });
    return booking;
  });
}

async function refundWithCredit(booking, refundAmount, note, creditRatio = 1) {
  await refundBooking(booking, refundAmount, { note });
  const creditBack = Math.round((booking.amounts.creditUsed ?? 0) * creditRatio);
  if (creditBack > 0) await returnCredit(booking, creditBack, note);
}

export async function rejectBooking(vendor, bookingId, user, reason) {
  const booking = await findVendorBooking(vendor, bookingId);
  if (booking.status !== 'pending_vendor') {
    throw new AppError(409, 'INVALID_STATUS_TRANSITION', 'Only new booking requests can be rejected');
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
  await saveFromStatus(booking, 'pending_vendor');
  await refundWithCredit(booking, booking.amounts.total, 'Vendor rejected the request');
  await booking.save();
  return booking;
}

export async function markDelivered(vendor, bookingId, user, photos = []) {
  const booking = await findVendorBooking(vendor, bookingId);
  if (booking.source === 'cart' && photos.length < settings.minHandoverPhotos) {
    throw new AppError(400, 'PHOTOS_REQUIRED', `Upload at least ${settings.minHandoverPhotos} delivery photos`);
  }
  transition(
    booking,
    'delivered',
    user._id,
    booking.source === 'quote' ? 'Service delivered' : 'Delivered with photos',
  );
  booking.handover.deliveryPhotos = photos;
  booking.handover.deliveredAt = new Date();
  await saveFromStatus(booking, 'confirmed');
  return booking;
}

export async function confirmDelivery(user, bookingId) {
  const booking = await findCustomerBooking(user, bookingId);
  transition(
    booking,
    'in_use',
    user._id,
    booking.source === 'quote' ? 'Customer confirmed the service' : 'Customer confirmed delivery',
  );
  booking.handover.customerConfirmedAt = new Date();
  await booking.save();
  return booking;
}

function computeClaim(booking, listings, { claimAmount, claimItems = [] }) {
  const items = claimItems.map((ci) => {
    const listing = listings.get(String(ci.listingId));
    const line = booking.items.find((i) => String(i.listingId) === String(ci.listingId));
    if (!listing || !line) throw new AppError(400, 'CLAIM_INVALID', 'Claimed item is not part of this booking');
    const key = ci.level === 'total_loss' ? 'totalLoss' : ci.level;
    const perUnit = listing.damageChart?.[key];
    if (!perUnit)
      throw new AppError(400, 'CLAIM_INVALID', `${listing.title} has no ${ci.level} amount in its damage chart`);
    const qty = Math.min(ci.qty ?? 1, line.qty);
    return { listingId: listing._id, title: listing.title, level: ci.level, qty, amount: perUnit * qty };
  });
  const amount = items.length ? items.reduce((sum, i) => sum + i.amount, 0) : claimAmount;
  const maxClaim = booking.amounts.deposit + (booking.protection ? settings.protectionCover : 0);
  if (!amount || amount > maxClaim) {
    throw new AppError(400, 'CLAIM_INVALID', `Claim must be between ₹1 and ₹${maxClaim / 100}`);
  }
  return { amount, items };
}

async function applyCondition(booking, { condition, claimAmount, claimItems, note, photos }) {
  const now = new Date();
  booking.handover.condition = condition;
  booking.handover.conditionAt = now;
  if (condition !== 'damaged') return;
  const ids = (claimItems ?? []).map((c) => c.listingId);
  const listings = new Map((await Listing.find({ _id: { $in: ids } })).map((l) => [l.id, l]));
  const claim = computeClaim(booking, listings, { claimAmount, claimItems });
  booking.damageClaim = {
    ...claim,
    photos: photos?.length ? photos : booking.handover.returnPhotos,
    note,
    status: 'pending',
    raisedAt: now,
    respondBy: new Date(now.getTime() + settings.claimResponseMin * MINUTE),
  };
  domainEvents.emit('booking:claim', booking);
}

export async function markReturned(vendor, bookingId, user, { photos, condition, claimAmount, claimItems, note }) {
  const booking = await findVendorBooking(vendor, bookingId);
  if (booking.source !== 'cart') throw new AppError(409, 'NOT_A_RENTAL', 'Only rentals are returned');
  transition(booking, 'returned', user._id, condition ? `Picked up, ${condition}` : 'Picked up');
  booking.handover.returnPhotos = photos;
  booking.handover.returnedAt = new Date();
  if (condition) await applyCondition(booking, { condition, claimAmount, claimItems, note });
  await booking.save();
  return booking;
}

export async function markCondition(vendor, bookingId, user, input) {
  const booking = await findVendorBooking(vendor, bookingId);
  if (booking.status !== 'returned' || booking.handover.condition) {
    throw new AppError(409, 'CONDITION_SET', 'Condition can only be set once, after pickup');
  }
  const deadline = booking.handover.returnedAt.getTime() + settings.conditionDeadlineMin * MINUTE;
  if (Date.now() > deadline)
    throw new AppError(409, 'CONDITION_DEADLINE', 'The 24 hour window to report damage has passed');
  await applyCondition(booking, input);
  booking.statusHistory.push({
    status: booking.status,
    at: new Date(),
    by: user._id,
    note: `Condition: ${input.condition}`,
  });
  await booking.save();
  return booking;
}

async function earnRepeatCredit(booking) {
  if (!booking.repeatCustomer) return;
  const credit = Math.round(booking.amounts.rent * settings.repeatCustomerCreditRate);
  await returnCredit(booking, credit, 'Repeat booking reward');
}

async function completeRental(booking, { customerBack, by = null, note }) {
  transition(booking, 'completed', by, note);
  booking.depositRefund = { amount: customerBack, refundedAt: new Date() };
  await earnRepeatCredit(booking);
  await booking.save();
  await refundBooking(booking, customerBack, { kind: 'deposit_refund', note });
  await queuePayout(booking, 'final');
  if (booking.amounts.protectionPayout > 0) await queuePayout(booking, 'protection');
}

export async function settleClaim(booking, { by = null, auto = false } = {}) {
  const claim = booking.damageClaim.amount;
  const covered = booking.protection ? Math.min(claim, settings.protectionCover) : 0;
  const fromDeposit = Math.min(claim - covered, booking.amounts.deposit);
  booking.amounts.protectionPayout = covered;
  booking.amounts.vendorPayout += fromDeposit;
  booking.damageClaim.status = 'accepted';
  booking.damageClaim.respondedAt = new Date();
  booking.damageClaim.autoAccepted = auto;
  await completeRental(booking, {
    customerBack: booking.amounts.deposit - fromDeposit,
    by,
    note: auto ? 'Damage claim accepted automatically after 48 hours' : 'Customer accepted the damage claim',
  });
  return booking;
}

export async function acceptClaim(user, bookingId) {
  const booking = await findCustomerBooking(user, bookingId);
  if (booking.damageClaim?.status !== 'pending') throw new AppError(409, 'NO_CLAIM', 'There is no open damage claim');
  return settleClaim(booking, { by: user._id });
}

export async function disputeClaim(user, bookingId, { message, evidence = [] }) {
  return runInTransaction(async (session) => {
    const booking = await Booking.findOne({ _id: bookingId, customerId: user._id }).session(session);
    if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (booking.damageClaim?.status !== 'pending') throw new AppError(409, 'NO_CLAIM', 'There is no open damage claim');
    if (Date.now() > booking.damageClaim.respondBy.getTime()) {
      throw new AppError(409, 'CLAIM_WINDOW_CLOSED', 'The 48 hour window to dispute this claim has passed');
    }
    const vendor = await Vendor.findById(booking.vendorId).session(session);
    await Dispute.create(
      [
        {
          bookingId: booking._id,
          raisedBy: user._id,
          raisedByRole: 'customer',
          reason: 'damage',
          claimAmount: booking.damageClaim.amount,
          evidence: [...booking.damageClaim.photos, ...evidence],
          responses: [
            ...(booking.damageClaim.note
              ? [{ by: vendor.userId, role: 'vendor', message: booking.damageClaim.note }]
              : []),
            { by: user._id, role: 'customer', message, files: evidence },
          ],
        },
      ],
      { session },
    );
    booking.damageClaim.status = 'disputed';
    booking.damageClaim.respondedAt = new Date();
    transition(booking, 'disputed', user._id, 'Customer disputed the damage claim');
    await booking.save({ session });
    return booking;
  });
}

async function addStrike(vendorId, bookingId) {
  const vendor = await Vendor.findByIdAndUpdate(
    vendorId,
    { $push: { strikes: { at: new Date(), bookingId } } },
    { returnDocument: 'after' },
  );
  const since = Date.now() - settings.strikeWindowDays * DAY;
  const recent = vendor.strikes.filter((s) => s.at.getTime() >= since).length;
  if (recent >= settings.strikesToSuspend) {
    vendor.status = 'suspended';
    vendor.statusReason = `${recent} cancellations in ${settings.strikeWindowDays} days`;
    await vendor.save();
    await Listing.updateMany({ vendorId, status: 'active' }, { status: 'paused' });
    await bumpCatalog();
    await notify(vendor.userId, {
      type: 'vendor',
      title: 'Vendor account suspended',
      body: vendor.statusReason,
      link: '/vendor',
    });
  }
}

export async function cancelBooking(user, bookingId, reason) {
  const { role, paid, result } = await runInTransaction(async (session) => {
    const found = await Booking.findById(bookingId).session(session);
    if (!found) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');

    const by = await bookingRole(user, found);
    if (by !== 'customer' && by !== 'vendor') throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (!['pending_vendor', 'awaiting_payment', 'confirmed'].includes(found.status)) {
      throw new AppError(409, 'CANNOT_CANCEL', 'This booking can no longer be cancelled');
    }
    if (by === 'vendor' && found.status === 'pending_vendor') {
      throw new AppError(409, 'USE_REJECT', 'Reject the request instead of cancelling it');
    }
    const payoutSent = Payment.exists({ kind: 'payout', bookingId, status: 'success' }).session(session);
    if (by === 'vendor' && (await payoutSent)) {
      throw new AppError(
        409,
        'PAYOUT_ALREADY_SENT',
        'You have already been paid for part of this booking. Contact our team to cancel it',
      );
    }

    const isPaid = Boolean(found.payment?.paymentId);
    const amounts = isPaid
      ? computeCancellation({ booking: found, by })
      : { refundAmount: 0, vendorAmount: 0, creditAmount: 0 };
    transition(found, 'cancelled', user._id, `Cancelled by ${by}: ${reason}`);
    found.cancellation = { by, reason, at: new Date(), ...amounts };
    await stopUnpaidPayouts(bookingId, session);
    await found.save({ session });
    return { role: by, paid: isPaid, result: amounts };
  });

  const booking = await Booking.findById(bookingId);
  const ratio = !paid || booking.amounts.total === 0 ? 1 : Math.min(1, result.refundAmount / booking.amounts.total);
  await refundWithCredit(booking, result.refundAmount, `Cancelled by ${role}`, ratio);
  if (result.creditAmount > 0) await returnCredit(booking, result.creditAmount, 'Vendor cancellation credit');
  if (!paid) await releaseCoupon(booking.couponCode, booking.customerId);
  await booking.save();

  if (role === 'vendor' && paid) await addStrike(booking.vendorId, booking._id);
  return booking;
}

export async function expireUnpaid(now = new Date()) {
  const cutoff = new Date(now.getTime() - settings.paymentTimeoutMin * MINUTE);
  const unpaid = await Booking.find({ status: 'awaiting_payment', createdAt: { $lt: cutoff } });
  for (const booking of unpaid) {
    transition(booking, 'cancelled', null, 'Payment not completed in time');
    booking.cancellation = { by: 'system', reason: 'Payment not completed', at: now, refundAmount: 0 };
    if (booking.amounts.creditUsed > 0)
      await returnCredit(booking, booking.amounts.creditUsed, 'Unpaid checkout expired');
    await releaseCoupon(booking.couponCode, booking.customerId);
    await booking.save();
  }
  return unpaid.length;
}

export async function autoCancelStale(now = new Date()) {
  const cutoff = new Date(now.getTime() - settings.vendorReplyTimeoutMin * MINUTE);
  const stale = await Booking.find({
    status: 'pending_vendor',
    $or: [{ 'payment.paidAt': { $lt: cutoff } }, { 'payment.paidAt': null, createdAt: { $lt: cutoff } }],
  });
  for (const booking of stale) {
    transition(booking, 'cancelled', null, 'Vendor did not respond in time');
    booking.cancellation = {
      by: 'system',
      reason: 'Vendor did not respond',
      at: now,
      ...computeCancellation({ booking, by: 'system' }),
    };
    await refundWithCredit(booking, booking.cancellation.refundAmount, 'Vendor did not respond');
    await booking.save();
  }
  return stale.length;
}

export async function defaultConditions(now = new Date()) {
  const cutoff = new Date(now.getTime() - settings.conditionDeadlineMin * MINUTE);
  const res = await Booking.updateMany(
    { status: 'returned', 'handover.condition': null, 'handover.returnedAt': { $lt: cutoff } },
    { 'handover.condition': 'good', 'handover.conditionAt': now },
  );
  return res.modifiedCount;
}

export async function autoAcceptClaims(now = new Date()) {
  const due = await Booking.find({
    status: 'returned',
    'damageClaim.status': 'pending',
    'damageClaim.respondBy': { $lt: now },
  });
  for (const booking of due) await settleClaim(booking, { auto: true });
  return due.length;
}

export async function autoCompleteReturns(now = new Date()) {
  const cutoff = new Date(now.getTime() - settings.payoutDelayMin * MINUTE);
  const ready = await Booking.find({
    status: 'returned',
    'handover.condition': 'good',
    'handover.returnedAt': { $lt: cutoff },
  });
  for (const booking of ready) {
    await completeRental(booking, {
      customerBack: booking.amounts.deposit,
      note: 'Deposit refunded; payout waiting for admin release',
    });
  }
  return ready.length;
}

export async function autoCompleteServices(now = new Date()) {
  const cutoff = new Date(now.getTime() - settings.payoutDelayMin * MINUTE);
  const ready = await Booking.find({
    source: 'quote',
    status: 'in_use',
    'handover.customerConfirmedAt': { $lt: cutoff },
    $expr: { $gte: ['$payment.paidAmount', '$amounts.total'] },
  });
  for (const booking of ready) {
    transition(booking, 'completed', null, 'Service completed; balance payout waiting for admin release');
    await earnRepeatCredit(booking);
    await booking.save();
    await queuePayout(booking, 'final');
  }
  return ready.length;
}

export async function sendReminders(now = new Date()) {
  const soon = new Date(now.getTime() + 24 * HOUR);
  const deliveries = await Booking.find({
    status: 'confirmed',
    startDate: { $lte: soon, $gte: toDay(now) },
    'reminders.deliverySentAt': null,
  });
  const pickups = await Booking.find({
    source: 'cart',
    status: { $in: ['delivered', 'in_use'] },
    endDate: { $lte: soon },
    'reminders.pickupSentAt': null,
  });
  for (const booking of deliveries) {
    booking.reminders.deliverySentAt = now;
    await booking.save();
    domainEvents.emit('booking:reminder', { booking, kind: 'delivery' });
  }
  for (const booking of pickups) {
    booking.reminders.pickupSentAt = now;
    await booking.save();
    domainEvents.emit('booking:reminder', { booking, kind: 'pickup' });
  }
  return deliveries.length + pickups.length;
}
