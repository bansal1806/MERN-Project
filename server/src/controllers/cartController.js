import { z } from 'zod';
import { Cart, Listing } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { ok } from '../utils/respond.js';
import { addDays, toDay } from '../utils/dates.js';
import { day, objectId } from '../utils/validators.js';
import { buildCartView } from '../services/cart.js';

const cartSchema = z
  .object({
    items: z.array(z.object({ listingId: objectId, qty: z.number().int().min(1).max(500) })).max(30),
    startDate: day.nullable().optional(),
    endDate: day.nullable().optional(),
    days: z.number().int().min(1).max(60).optional(),
    fulfilment: z.object({ delivery: z.boolean(), setup: z.boolean() }).partial().optional(),
    protection: z.boolean().optional(),
    eventAddressId: objectId.nullable().optional(),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    message: 'endDate must be on or after startDate',
    path: ['endDate'],
  })
  .refine((v) => !v.startDate || toDay(v.startDate) >= toDay(new Date()), {
    message: 'startDate cannot be in the past',
    path: ['startDate'],
  });

async function loadCart(userId) {
  return (await Cart.findOne({ userId })) ?? new Cart({ userId, items: [] });
}

export async function getCart(req, res) {
  const cart = await loadCart(req.user._id);
  ok(res, await buildCartView(cart));
}

export async function replaceCart(req, res) {
  const data = cartSchema.parse(req.body);

  const merged = new Map();
  for (const item of data.items) merged.set(item.listingId, (merged.get(item.listingId) ?? 0) + item.qty);

  const listings = await Listing.find({ _id: { $in: [...merged.keys()] }, status: 'active', type: 'rental' }).select('_id');
  if (listings.length !== merged.size) {
    throw new ApiError(400, 'LISTING_UNAVAILABLE', 'Some items are not available for rent');
  }

  if (data.eventAddressId && !req.user.addresses.id(data.eventAddressId)) {
    throw new ApiError(400, 'ADDRESS_INVALID', 'Address not found in your profile');
  }

  const cart = await loadCart(req.user._id);
  cart.items = [...merged].map(([listingId, qty]) => ({ listingId, qty }));
  if (data.startDate !== undefined) cart.startDate = data.startDate ? toDay(data.startDate) : undefined;
  if (data.endDate !== undefined) cart.endDate = data.endDate ? toDay(data.endDate) : undefined;
  if (data.days) {
    if (!cart.startDate) throw new ApiError(400, 'DATES_REQUIRED', 'Choose a start date along with the number of days');
    cart.endDate = addDays(cart.startDate, data.days - 1);
  }
  if (data.fulfilment) cart.fulfilment = { ...cart.fulfilment.toObject(), ...data.fulfilment };
  if (data.protection !== undefined) cart.protection = data.protection;
  if (data.eventAddressId !== undefined) cart.eventAddressId = data.eventAddressId ?? undefined;
  await cart.save();

  ok(res, await buildCartView(cart));
}
