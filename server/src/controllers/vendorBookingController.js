import { Booking, BOOKING_STATUSES } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';
import { CONTACT_VISIBLE_STATUSES } from '../services/access.js';
import { acceptBooking, markCondition, markDelivered, markReturned, rejectBooking } from '../services/booking.js';

const EARNING_STATUSES = ['confirmed', 'delivered', 'in_use', 'returned', 'disputed', 'completed'];

function withCustomer(booking) {
  const json = booking.toJSON();
  const customer = booking.customerId;
  const visible = CONTACT_VISIBLE_STATUSES.includes(booking.status);
  json.customerId = customer?._id ?? customer;
  json.customer = { id: customer?._id, name: customer?.name, phone: visible ? customer?.phone : null };
  if (!visible) json.eventAddress = { city: booking.eventAddress?.city, pincode: booking.eventAddress?.pincode };
  return json;
}

async function reload(id) {
  return withCustomer(await Booking.findById(id).populate('customerId', 'name phone'));
}

export async function list(req, res) {
  const { page, limit, status } = req.query;
  const filter = { vendorId: req.vendor._id };
  if (status) {
    const statuses = status.split(',');
    if (statuses.some((s) => !BOOKING_STATUSES.includes(s)))
      throw new AppError(400, 'VALIDATION_ERROR', 'Unknown status');
    filter.status = { $in: statuses };
  }
  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .sort({ startDate: 1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('customerId', 'name phone'),
    Booking.countDocuments(filter),
  ]);
  ok(res, bookings.map(withCustomer), { meta: { page, limit, total } });
}

export async function getOne(req, res) {
  const booking = await Booking.findOne({ _id: req.params.id, vendorId: req.vendor._id }).populate(
    'customerId',
    'name phone',
  );
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  ok(res, withCustomer(booking));
}

export async function accept(req, res) {
  const booking = await acceptBooking(req.vendor, req.params.id, req.user);
  ok(res, await reload(booking._id));
}

export async function reject(req, res) {
  const booking = await rejectBooking(req.vendor, req.params.id, req.user, req.body.reason);
  ok(res, await reload(booking._id));
}

export async function deliver(req, res) {
  const booking = await markDelivered(req.vendor, req.params.id, req.user, req.body.photos);
  ok(res, await reload(booking._id));
}

export async function markReturn(req, res) {
  const booking = await markReturned(req.vendor, req.params.id, req.user, req.body);
  ok(res, await reload(booking._id));
}

export async function condition(req, res) {
  const booking = await markCondition(req.vendor, req.params.id, req.user, req.body);
  ok(res, await reload(booking._id));
}

function monthRange(key) {
  const [year, month] = key.split('-').map(Number);
  return { from: new Date(Date.UTC(year, month - 1, 1)), to: new Date(Date.UTC(year, month, 1)) };
}

export async function earnings(req, res) {
  const monthKey = req.query.month ?? new Date().toISOString().slice(0, 7);
  const { from, to } = monthRange(monthKey);

  const [monthRow] = await Booking.aggregate([
    {
      $match: {
        vendorId: req.vendor._id,
        status: { $in: EARNING_STATUSES },
        startDate: { $gte: from, $lt: to },
      },
    },
    { $group: { _id: null, payout: { $sum: '$amounts.vendorPayout' }, bookings: { $sum: 1 } } },
  ]);

  const rows = await Booking.aggregate([
    { $match: { vendorId: req.vendor._id, status: { $in: EARNING_STATUSES } } },
    {
      $group: {
        _id: { $cond: [{ $ifNull: ['$payoutAt', false] }, 'paid', 'upcoming'] },
        payout: { $sum: '$amounts.vendorPayout' },
        commission: { $sum: '$amounts.commission' },
        rent: { $sum: '$amounts.rent' },
        bookings: { $sum: 1 },
      },
    },
  ]);
  const empty = { payout: 0, commission: 0, rent: 0, bookings: 0 };
  const pick = (key) => {
    const { _id, ...rest } = rows.find((r) => r._id === key) ?? { _id: key, ...empty };
    return rest;
  };
  ok(res, {
    month: { key: monthKey, payout: monthRow?.payout ?? 0, bookings: monthRow?.bookings ?? 0 },
    paid: pick('paid'),
    upcoming: pick('upcoming'),
    commissionRate: req.vendor.commissionRate,
  });
}
