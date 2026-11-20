import { z } from 'zod';
import { Booking, BOOKING_STATUSES } from '../models/index.js';
import { settings } from '../config/settings.js';
import { ApiError } from '../utils/ApiError.js';
import { ok } from '../utils/respond.js';
import { idParam, money, pagination } from '../utils/validators.js';
import { CONTACT_VISIBLE_STATUSES } from '../services/access.js';
import { acceptBooking, markDelivered, markReturned, rejectBooking } from '../services/booking.js';

const photos = z.array(z.url()).min(settings.minHandoverPhotos, `Upload at least ${settings.minHandoverPhotos} photos`).max(10);

const EARNING_STATUSES = ['confirmed', 'delivered', 'in_use', 'returned', 'disputed', 'completed'];

const listSchema = pagination.extend({ status: z.string().optional() });
const earningsSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM').optional(),
});
const rejectSchema = z.object({ reason: z.string().trim().min(3).max(300) });
const deliverSchema = z.object({ photos });
const returnSchema = z
  .object({
    photos,
    condition: z.enum(['good', 'damaged']),
    claimAmount: money.optional(),
    note: z.string().max(500).optional(),
  })
  .refine((v) => v.condition === 'good' || v.claimAmount > 0, {
    message: 'Enter the damage claim amount',
    path: ['claimAmount'],
  });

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
  const { page, limit, status } = listSchema.parse(req.query);
  const filter = { vendorId: req.vendor._id };
  if (status) {
    const statuses = status.split(',');
    if (statuses.some((s) => !BOOKING_STATUSES.includes(s))) throw new ApiError(400, 'VALIDATION_ERROR', 'Unknown status');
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
  const booking = await Booking.findOne({ _id: idParam(req), vendorId: req.vendor._id }).populate('customerId', 'name phone');
  if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  ok(res, withCustomer(booking));
}

export async function accept(req, res) {
  const booking = await acceptBooking(req.vendor, idParam(req), req.user);
  ok(res, await reload(booking._id));
}

export async function reject(req, res) {
  const { reason } = rejectSchema.parse(req.body);
  const booking = await rejectBooking(req.vendor, idParam(req), req.user, reason);
  ok(res, await reload(booking._id));
}

export async function deliver(req, res) {
  const { photos: urls } = deliverSchema.parse(req.body);
  const booking = await markDelivered(req.vendor, idParam(req), req.user, urls);
  ok(res, await reload(booking._id));
}

export async function markReturn(req, res) {
  const data = returnSchema.parse(req.body);
  const booking = await markReturned(req.vendor, idParam(req), req.user, data);
  ok(res, await reload(booking._id));
}

function monthRange(key) {
  const [year, month] = key.split('-').map(Number);
  return { from: new Date(Date.UTC(year, month - 1, 1)), to: new Date(Date.UTC(year, month, 1)) };
}

export async function earnings(req, res) {
  const { month } = earningsSchema.parse(req.query);
  const monthKey = month ?? new Date().toISOString().slice(0, 7);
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
        _id: { $cond: [{ $eq: ['$status', 'completed'] }, 'paid', 'upcoming'] },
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
