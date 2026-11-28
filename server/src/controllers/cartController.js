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

  const current = await Cart.findOne({ userId: req.user._id }).select('startDate').lean();
  const set = { items: [...merged].map(([listingId, qty]) => ({ listingId, qty })) };
  const unset = {};
  const assign = (path, value) => {
    if (value === undefined || value === null) unset[path] = '';
    else set[path] = value;
  };

  let startDate = current?.startDate;
  if (data.startDate !== undefined) {
    startDate = data.startDate ? toDay(data.startDate) : undefined;
    assign('startDate', startDate);
  }
  if (data.endDate !== undefined) assign('endDate', data.endDate ? toDay(data.endDate) : undefined);
  if (data.days) {
    if (!startDate) throw new AppError(400, 'DATES_REQUIRED', 'Choose a start date along with the number of days');
    assign('endDate', addDays(startDate, data.days - 1));
  }
  for (const [key, value] of Object.entries(data.fulfilment ?? {})) assign(`fulfilment.${key}`, value);
  if (data.protection !== undefined) assign('protection', data.protection);
  if (data.eventAddressId !== undefined) assign('eventAddressId', data.eventAddressId);
  if (data.couponCode !== undefined) assign('couponCode', data.couponCode ? data.couponCode.toUpperCase() : null);
  if (data.useCredit !== undefined) assign('useCredit', data.useCredit);

  const cart = await Cart.findOneAndUpdate(
    { userId: req.user._id },
    { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );

  ok(res, await buildCartView(cart, req.user));
}
