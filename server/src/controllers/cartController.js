import { Cart, Listing } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';
import { addDays, toDay } from '../utils/dates.js';
import { buildCartView } from '../services/cart.js';

async function loadCart(userId) {
  return (await Cart.findOne({ userId })) ?? new Cart({ userId, items: [] });
}

export async function getCart(req, res) {
  const cart = await loadCart(req.user._id);
  ok(res, await buildCartView(cart, req.user));
}

export async function replaceCart(req, res) {
  const data = req.body;

  const merged = new Map();
  for (const item of data.items) merged.set(item.listingId, (merged.get(item.listingId) ?? 0) + item.qty);

  const listings = await Listing.find({ _id: { $in: [...merged.keys()] }, status: 'active', type: 'rental' }).select(
    '_id',
  );
  if (listings.length !== merged.size) {
    throw new AppError(400, 'LISTING_UNAVAILABLE', 'Some items are not available for rent');
  }

  if (data.eventAddressId && !req.user.addresses.id(data.eventAddressId)) {
    throw new AppError(400, 'ADDRESS_INVALID', 'Address not found in your profile');
  }

  const cart = await loadCart(req.user._id);
  cart.items = [...merged].map(([listingId, qty]) => ({ listingId, qty }));
  if (data.startDate !== undefined) cart.startDate = data.startDate ? toDay(data.startDate) : undefined;
  if (data.endDate !== undefined) cart.endDate = data.endDate ? toDay(data.endDate) : undefined;
  if (data.days) {
    if (!cart.startDate) throw new AppError(400, 'DATES_REQUIRED', 'Choose a start date along with the number of days');
    cart.endDate = addDays(cart.startDate, data.days - 1);
  }
  if (data.fulfilment) cart.fulfilment = { ...cart.fulfilment.toObject(), ...data.fulfilment };
  if (data.protection !== undefined) cart.protection = data.protection;
  if (data.eventAddressId !== undefined) cart.eventAddressId = data.eventAddressId ?? undefined;
  if (data.couponCode !== undefined) cart.couponCode = data.couponCode ? data.couponCode.toUpperCase() : undefined;
  if (data.useCredit !== undefined) cart.useCredit = data.useCredit;
  await cart.save();

  ok(res, await buildCartView(cart, req.user));
}
