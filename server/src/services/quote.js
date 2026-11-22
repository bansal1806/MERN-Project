import { Booking, Quote, Requirement, Vendor } from '../models/index.js';
import { settings } from '../config/settings.js';
import { AppError } from '../utils/AppError.js';
import { toDay } from '../utils/dates.js';
import { runInTransaction } from '../utils/transaction.js';
import { emitToUser } from '../sockets/index.js';
import { priceService } from './pricing.js';
import { createOrderFor } from './payment.js';
import { notify } from './notify.js';

export const MAX_COUNTERS = 3;

const rupees = (paise) => `₹${(paise / 100).toLocaleString('en-IN')}`;

async function vendorsNear(point) {
  return Vendor.aggregate([
    {
      $geoNear: {
        near: point,
        distanceField: 'distanceM',
        maxDistance: 100000,
        spherical: true,
        query: { status: 'approved' },
      },
    },
    { $match: { $expr: { $lte: ['$distanceM', { $multiply: ['$serviceRadiusKm', 1000] }] } } },
    { $project: { userId: 1, businessName: 1 } },
  ]);
}

export async function postRequirement(user, data) {
  const eventDate = toDay(data.eventDate);
  if (eventDate < toDay(new Date())) throw new AppError(400, 'INVALID_DATES', 'Event date is in the past');
  const requirement = await Requirement.create({
    ...data,
    eventDate,
    endDate: data.endDate ? toDay(data.endDate) : eventDate,
    postedBy: user._id,
    organisationId: user.organisationId,
    expiresAt: data.expiresAt ?? new Date(eventDate.getTime() + 24 * 3600 * 1000 - 1),
  });

  const vendors = await vendorsNear(requirement.location);
  for (const v of vendors) {
    await notify(v.userId, {
      type: 'requirement',
      title: 'New requirement near you',
      body: `${requirement.eventType} on ${eventDate.toISOString().slice(0, 10)}${requirement.guests ? `, ${requirement.guests} guests` : ''}`,
      link: `/vendor/requirements/${requirement.id}`,
      data: { requirementId: requirement.id },
    });
  }
  return { requirement, notifiedVendors: vendors.length };
}

export async function openRequirementsFor(vendor, { page, limit }) {
  const now = new Date();
  const [rows] = await Requirement.aggregate([
    {
      $geoNear: {
        near: vendor.location,
        distanceField: 'distanceM',
        maxDistance: vendor.serviceRadiusKm * 1000,
        spherical: true,
        query: { status: 'open', expiresAt: { $gt: now } },
      },
    },
    {
      $facet: {
        items: [
          { $sort: { eventDate: 1, _id: 1 } },
          { $skip: (page - 1) * limit },
          { $limit: limit },
          {
            $lookup: {
              from: 'quotes',
              let: { rid: '$_id' },
              pipeline: [
                {
                  $match: {
                    $expr: { $and: [{ $eq: ['$requirementId', '$$rid'] }, { $eq: ['$vendorId', vendor._id] }] },
                  },
                },
              ],
              as: 'myQuote',
            },
          },
          {
            $project: {
              _id: 0,
              id: '$_id',
              eventType: 1,
              eventDate: 1,
              endDate: 1,
              guests: 1,
              budgetMin: 1,
              budgetMax: 1,
              details: 1,
              categories: 1,
              expiresAt: 1,
              distanceKm: { $round: [{ $divide: ['$distanceM', 1000] }, 1] },
              myQuote: { $arrayElemAt: ['$myQuote', 0] },
            },
          },
        ],
        total: [{ $count: 'count' }],
      },
    },
  ]);
  return { items: rows.items, meta: { page, limit, total: rows.total[0]?.count ?? 0 } };
}

export async function myRequirements(user) {
  const requirements = await Requirement.find({ postedBy: user._id }).sort({ createdAt: -1 });
  const quotes = await Quote.find({ requirementId: { $in: requirements.map((r) => r._id) } })
    .populate('vendorId', 'businessName ratingAvg ratingCount logoUrl')
    .sort({ createdAt: 1 });
  return requirements.map((r) => ({
    ...r.toJSON(),
    quotes: quotes.filter((q) => q.requirementId.equals(r._id)).map((q) => q.toJSON()),
  }));
}

function lastRound(quote) {
  return quote.rounds[quote.rounds.length - 1];
}

function currentAmount(quote) {
  return lastRound(quote).amount;
}

export async function sendQuote(vendor, requirementId, { amount, message, listingId }) {
  const requirement = await Requirement.findById(requirementId);
  if (!requirement || requirement.status !== 'open' || requirement.expiresAt < new Date()) {
    throw new AppError(404, 'REQUIREMENT_NOT_FOUND', 'This requirement is not open for quotes');
  }
  if (await Quote.exists({ requirementId, vendorId: vendor._id })) {
    throw new AppError(409, 'QUOTE_EXISTS', 'You have already quoted on this requirement; send a counter instead');
  }
  const quote = await Quote.create({
    requirementId,
    vendorId: vendor._id,
    listingId,
    rounds: [{ by: 'vendor', amount, message }],
    status: 'sent',
  });
  const payload = { quoteId: quote.id, requirementId, vendor: vendor.businessName, amount };
  emitToUser(requirement.postedBy, 'quote:new', payload);
  await notify(requirement.postedBy, {
    type: 'quote',
    title: `New quote from ${vendor.businessName}`,
    body: `${rupees(amount)} for your ${requirement.eventType}`,
    link: `/requirements/${requirementId}`,
    data: payload,
  });
  return quote;
}

async function loadQuoteFor(user, quoteId) {
  const quote = await Quote.findById(quoteId);
  if (!quote) throw new AppError(404, 'QUOTE_NOT_FOUND', 'Quote not found');
  const [requirement, vendor] = await Promise.all([
    Requirement.findById(quote.requirementId),
    Vendor.findById(quote.vendorId),
  ]);
  const side = requirement.postedBy.equals(user._id) ? 'customer' : vendor.userId.equals(user._id) ? 'vendor' : null;
  if (!side) throw new AppError(404, 'QUOTE_NOT_FOUND', 'Quote not found');
  return { quote, requirement, vendor, side };
}

export async function counterQuote(user, quoteId, { amount, message }) {
  const { quote, requirement, vendor, side } = await loadQuoteFor(user, quoteId);
  if (!['sent', 'countered'].includes(quote.status) || requirement.status !== 'open') {
    throw new AppError(409, 'QUOTE_CLOSED', 'This quote can no longer be changed');
  }
  if (lastRound(quote).by === side) throw new AppError(409, 'NOT_YOUR_TURN', 'Wait for the other side to respond');
  if (quote.rounds.length - 1 >= MAX_COUNTERS) {
    throw new AppError(
      409,
      'MAX_ROUNDS',
      `Only ${MAX_COUNTERS} counter-offers are allowed; accept or reject this quote`,
    );
  }
  quote.rounds.push({ by: side, amount, message });
  quote.status = 'countered';
  await quote.save();

  const otherUserId = side === 'customer' ? vendor.userId : requirement.postedBy;
  const payload = {
    quoteId: quote.id,
    requirementId: requirement.id,
    by: side,
    amount,
    roundsLeft: MAX_COUNTERS - (quote.rounds.length - 1),
  };
  emitToUser(otherUserId, 'quote:updated', payload);
  await notify(otherUserId, {
    type: 'quote',
    title: 'Counter-offer received',
    body: `${side === 'customer' ? 'The customer' : vendor.businessName} offered ${rupees(amount)}`,
    link: side === 'customer' ? `/vendor/quotes/${quote.id}` : `/requirements/${requirement.id}`,
    data: payload,
  });
  return quote;
}

export async function rejectQuote(user, quoteId) {
  const { quote, side } = await loadQuoteFor(user, quoteId);
  if (side !== 'customer') throw new AppError(403, 'FORBIDDEN', 'Only the customer can reject a quote');
  if (!['sent', 'countered'].includes(quote.status))
    throw new AppError(409, 'QUOTE_CLOSED', 'This quote is already closed');
  quote.status = 'rejected';
  await quote.save();
  return quote;
}

export async function acceptQuote(user, quoteId, { payment = 'advance', eventAddressId } = {}) {
  const { nextBookingNo } = await import('./booking.js');
  const { quote: found, side } = await loadQuoteFor(user, quoteId);
  if (side !== 'customer')
    throw new AppError(403, 'FORBIDDEN', 'Only the customer who posted the requirement can accept');
  if (!['sent', 'countered'].includes(found.status))
    throw new AppError(409, 'QUOTE_CLOSED', 'This quote is already closed');
  if (lastRound(found).by !== 'vendor') {
    throw new AppError(409, 'WAITING_FOR_VENDOR', 'The vendor has not answered your last counter-offer yet');
  }
  const address = eventAddressId ? user.addresses.id(eventAddressId) : null;
  if (eventAddressId && !address) throw new AppError(400, 'ADDRESS_INVALID', 'Address not found in your profile');

  const booking = await runInTransaction(async (session) => {
    const quote = await Quote.findById(quoteId).session(session);
    const requirement = await Requirement.findOneAndUpdate(
      { _id: quote.requirementId, status: 'open' },
      { status: 'awarded' },
      { session, returnDocument: 'after' },
    );
    if (!requirement) throw new AppError(409, 'REQUIREMENT_CLOSED', 'This requirement is no longer open');
    const vendor = await Vendor.findById(quote.vendorId).session(session);
    if (vendor.status !== 'approved')
      throw new AppError(409, 'VENDOR_UNAVAILABLE', 'This vendor is not taking bookings right now');

    const amount = currentAmount(quote);
    const amounts = priceService({
      amount,
      commissionRate: settings.commissionService,
      advance: payment === 'advance',
    });
    const [created] = await Booking.create(
      [
        {
          bookingNo: await nextBookingNo(session),
          customerId: user._id,
          organisationId: requirement.organisationId,
          vendorId: vendor._id,
          source: 'quote',
          quoteId: quote._id,
          items: [
            {
              listingId: quote.listingId,
              titleSnapshot: `${requirement.eventType} by ${vendor.businessName}`,
              qty: 1,
              pricePerDay: amount,
              days: 1,
              deposit: 0,
              lineTotal: amount,
            },
          ],
          startDate: requirement.eventDate,
          endDate: requirement.endDate ?? requirement.eventDate,
          eventAddress: address
            ? { label: address.label, line1: address.line1, city: address.city, pincode: address.pincode }
            : { line1: requirement.address, city: 'Jaipur' },
          eventLocation: requirement.location,
          amounts,
          status: 'awaiting_payment',
          statusHistory: [{ status: 'awaiting_payment', at: new Date(), by: user._id, note: 'Quote accepted' }],
        },
      ],
      { session },
    );
    quote.status = 'accepted';
    quote.finalAmount = amount;
    quote.bookingId = created._id;
    await quote.save({ session });
    await Quote.updateMany(
      { requirementId: requirement._id, _id: { $ne: quote._id }, status: { $in: ['sent', 'countered'] } },
      { status: 'rejected' },
      { session },
    );
    return created;
  });

  const razorpayOrder = await createOrderFor(user, [booking]);
  const vendor = await Vendor.findById(booking.vendorId).select('userId');
  await notify(vendor.userId, {
    type: 'quote',
    title: 'Your quote was accepted',
    body: `${booking.bookingNo}: ${rupees(booking.amounts.rent)}. Waiting for the customer's payment.`,
    link: `/vendor/bookings/${booking.id}`,
  });
  return { booking, razorpayOrder };
}

export async function expireQuotes(now = new Date()) {
  const expired = await Requirement.find({ status: 'open', expiresAt: { $lt: now } }).select('_id');
  if (!expired.length) return 0;
  const ids = expired.map((r) => r._id);
  await Requirement.updateMany({ _id: { $in: ids } }, { status: 'closed' });
  const res = await Quote.updateMany(
    { requirementId: { $in: ids }, status: { $in: ['sent', 'countered'] } },
    { status: 'expired' },
  );
  return expired.length + res.modifiedCount;
}
