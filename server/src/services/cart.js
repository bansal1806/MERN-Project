import { Listing } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { daysBetweenInclusive } from '../utils/dates.js';
import { priceBooking } from './pricing.js';
import { previewDiscounts } from './booking.js';

const AMOUNT_KEYS = [
  'rent',
  'deliveryFee',
  'setupFee',
  'protectionFee',
  'convenienceFee',
  'gst',
  'deposit',
  'discount',
  'creditUsed',
  'total',
];

export async function buildCartView(cart, user) {
  const ids = cart.items.map((i) => i.listingId);
  const listings = await Listing.find({ _id: { $in: ids } }).populate('vendorId', 'businessName status commissionRate');
  const byId = new Map(listings.map((l) => [l.id, l]));

  const items = cart.items.map((item) => {
    const listing = byId.get(String(item.listingId));
    const available = Boolean(listing && listing.status === 'active' && listing.vendorId?.status === 'approved');
    return {
      listingId: item.listingId,
      qty: item.qty,
      available,
      listing: listing && {
        id: listing.id,
        title: listing.title,
        image: listing.images[0]?.url,
        pricePerDay: listing.pricePerDay,
        depositPerUnit: listing.depositPerUnit,
        quantity: listing.quantity,
        vendorId: listing.vendorId?._id,
        vendorName: listing.vendorId?.businessName,
      },
    };
  });

  const groups = new Map();
  for (const item of cart.items) {
    const listing = byId.get(String(item.listingId));
    if (!listing || listing.status !== 'active' || listing.vendorId?.status !== 'approved') continue;
    const key = String(listing.vendorId._id);
    if (!groups.has(key)) groups.set(key, { vendor: listing.vendorId, lines: [] });
    groups.get(key).lines.push({ listing, qty: item.qty });
  }

  const hasDates = Boolean(cart.startDate && cart.endDate);
  const vendors = [];
  for (const { vendor, lines } of groups.values()) {
    const base = { vendorId: vendor._id, businessName: vendor.businessName };
    if (!hasDates) {
      vendors.push(base);
      continue;
    }
    try {
      const priced = priceBooking({
        lines,
        startDate: cart.startDate,
        endDate: cart.endDate,
        fulfilment: cart.fulfilment,
        protection: cart.protection,
        commissionRate: vendor.commissionRate,
      });
      const { commission, vendorPayout, gatewayFee, payNow, ...customerAmounts } = priced.amounts;
      vendors.push({
        ...base,
        days: priced.days,
        items: priced.items,
        fulfilment: priced.fulfilment,
        amounts: customerAmounts,
      });
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      vendors.push({ ...base, error: { code: err.code, message: err.message } });
    }
  }

  const priced = vendors.filter((v) => v.amounts);
  const totals = hasDates
    ? Object.fromEntries(AMOUNT_KEYS.map((k) => [k, priced.reduce((sum, v) => sum + v.amounts[k], 0)]))
    : null;

  let couponError = null;
  if (totals && user && (cart.couponCode || cart.useCredit)) {
    try {
      const { discount, credit } = await previewDiscounts(
        user,
        priced.map((v) => v.amounts),
        {
          couponCode: cart.couponCode,
          useCredit: cart.useCredit,
        },
      );
      totals.discount = discount;
      totals.creditUsed = credit;
      totals.total -= discount + credit;
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      couponError = { code: err.code, message: err.message };
      if (cart.useCredit) {
        const { credit } = await previewDiscounts(
          user,
          priced.map((v) => v.amounts),
          { useCredit: true },
        );
        totals.creditUsed = credit;
        totals.total -= credit;
      }
    }
  }

  return {
    items,
    startDate: cart.startDate ?? null,
    endDate: cart.endDate ?? null,
    days: hasDates ? daysBetweenInclusive(cart.startDate, cart.endDate) : null,
    fulfilment: cart.fulfilment,
    protection: cart.protection,
    eventAddressId: cart.eventAddressId ?? null,
    couponCode: cart.couponCode ?? null,
    couponError,
    useCredit: cart.useCredit ?? false,
    creditBalance: user?.creditBalance ?? 0,
    vendors,
    totals,
  };
}
