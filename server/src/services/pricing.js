import { settings } from '../config/settings.js';
import { ApiError } from '../utils/ApiError.js';
import { daysBetweenInclusive } from '../utils/dates.js';

const sum = (list, key) => list.reduce((total, item) => total + item[key], 0);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function unitPriceFor(listing, qty) {
  const tiers = (listing.bulkPricing || []).filter((t) => qty >= t.minQty).sort((a, b) => b.minQty - a.minQty);
  return tiers.length ? tiers[0].pricePerDay : listing.pricePerDay;
}

export function priceBooking({
  lines,
  startDate,
  endDate,
  fulfilment = {},
  protection = false,
  commissionRate = settings.commissionRental,
}) {
  const days = daysBetweenInclusive(startDate, endDate);
  if (days < 1) throw new ApiError(400, 'INVALID_DATES', 'End date must be on or after start date');

  const items = lines.map(({ listing, qty }) => {
    if (days < listing.minDays || days > listing.maxDays) {
      throw new ApiError(
        400,
        'BOOKING_DAYS_INVALID',
        `${listing.title} can be rented for ${listing.minDays} to ${listing.maxDays} days`,
      );
    }
    if (qty > listing.quantity) {
      throw new ApiError(400, 'QTY_TOO_HIGH', `Only ${listing.quantity} units of ${listing.title} exist`);
    }
    const pricePerDay = unitPriceFor(listing, qty);
    const lineTotal = pricePerDay * qty * days;
    const deposit = Math.min((listing.depositPerUnit || 0) * qty, Math.max(lineTotal, settings.depositMin));
    return {
      listingId: listing._id,
      titleSnapshot: listing.title,
      image: listing.images?.[0]?.url,
      qty,
      pricePerDay,
      days,
      deposit,
      lineTotal,
    };
  });

  const rent = sum(items, 'lineTotal');
  const deposit = sum(items, 'deposit');

  const deliverable = lines.filter((l) => l.listing.delivery?.available);
  const delivery = Boolean(fulfilment.delivery) && deliverable.length > 0;
  const vendorDeliveryFee = delivery ? Math.max(...deliverable.map((l) => l.listing.delivery.baseFee || 0)) : 0;

  const settable = lines.filter((l) => l.listing.setup?.available);
  const setup = Boolean(fulfilment.setup) && settable.length > 0;
  const vendorSetupFee = setup ? settable.reduce((total, l) => total + (l.listing.setup.fee || 0), 0) : 0;

  const deliveryFee = Math.round(vendorDeliveryFee * (1 + settings.fulfilmentMargin));
  const setupFee = Math.round(vendorSetupFee * (1 + settings.fulfilmentMargin));
  const protectionFee = protection ? Math.max(settings.protectionMin, Math.round(rent * settings.protectionRate)) : 0;
  const convenienceFee = clamp(Math.round(rent * settings.convenienceRate), settings.convenienceMin, settings.convenienceMax);
  const platformFees = protectionFee + convenienceFee + (deliveryFee - vendorDeliveryFee) + (setupFee - vendorSetupFee);
  const gst = Math.round(platformFees * settings.gstRate);
  const commission = Math.round(rent * commissionRate);
  const total = rent + deliveryFee + setupFee + protectionFee + convenienceFee + gst + deposit;

  return {
    days,
    items,
    fulfilment: { delivery, setup },
    protection: Boolean(protection),
    amounts: {
      rent,
      deliveryFee,
      setupFee,
      protectionFee,
      convenienceFee,
      gst,
      deposit,
      total,
      commission,
      vendorPayout: rent + vendorDeliveryFee + vendorSetupFee - commission,
    },
  };
}
