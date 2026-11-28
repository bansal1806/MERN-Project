import { toPaise } from './format';

const rupeesText = (paise) => (paise === undefined || paise === null ? '' : String(paise / 100));
const optionalPaise = (text) => (text === '' || text === undefined ? undefined : toPaise(text));

export function toEditorForm(listing) {
  const l = listing ?? {};
  return {
    type: l.type ?? 'rental',
    categoryId: String(l.categoryId?.id ?? l.categoryId?._id ?? l.categoryId ?? ''),
    title: l.title ?? '',
    description: l.description ?? '',
    tags: (l.tags ?? []).join(', '),
    quantity: String(l.quantity ?? 1),
    pricePerDay: rupeesText(l.pricePerDay),
    depositPerUnit: rupeesText(l.depositPerUnit),
    minDays: String(l.minDays ?? 1),
    maxDays: String(l.maxDays ?? 30),
    deliveryAvailable: l.delivery?.available ?? true,
    deliveryBaseFee: rupeesText(l.delivery?.baseFee),
    deliveryFeePerKm: rupeesText(l.delivery?.feePerKm),
    setupAvailable: l.setup?.available ?? false,
    setupFee: rupeesText(l.setup?.fee),
    bulkPricing: (l.bulkPricing ?? []).map((t) => ({
      minQty: String(t.minQty),
      pricePerDay: rupeesText(t.pricePerDay),
    })),
    damageMinor: rupeesText(l.damageChart?.minor),
    damageMajor: rupeesText(l.damageChart?.major),
    damageTotalLoss: rupeesText(l.damageChart?.totalLoss),
    priceFrom: rupeesText(l.priceFrom),
    priceTo: rupeesText(l.priceTo),
    priceUnit: l.priceUnit ?? 'per_event',
    capacityMin: l.capacity?.min === undefined ? '' : String(l.capacity.min),
    capacityMax: l.capacity?.max === undefined ? '' : String(l.capacity.max),
    packages: (l.packages ?? []).map((p) => ({
      name: p.name,
      price: rupeesText(p.price),
      includes: (p.includes ?? []).join(', '),
    })),
  };
}

export function toListingBody(form, images, { includeType }) {
  const list = (text) =>
    text
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  const base = {
    ...(includeType ? { type: form.type } : {}),
    categoryId: form.categoryId,
    title: form.title.trim(),
    description: form.description,
    tags: list(form.tags),
    images: images.filter((i) => i.url).map((i) => ({ url: i.url, ...(i.publicId ? { publicId: i.publicId } : {}) })),
  };
  if (form.type === 'rental') {
    const damage = {
      minor: optionalPaise(form.damageMinor),
      major: optionalPaise(form.damageMajor),
      totalLoss: optionalPaise(form.damageTotalLoss),
    };
    return {
      ...base,
      quantity: Number(form.quantity),
      pricePerDay: toPaise(form.pricePerDay),
      depositPerUnit: toPaise(form.depositPerUnit || 0),
      minDays: Number(form.minDays) || 1,
      maxDays: Number(form.maxDays) || 30,
      delivery: {
        available: form.deliveryAvailable,
        baseFee: toPaise(form.deliveryBaseFee || 0),
        feePerKm: toPaise(form.deliveryFeePerKm || 0),
      },
      setup: { available: form.setupAvailable, fee: toPaise(form.setupFee || 0) },
      bulkPricing: form.bulkPricing
        .filter((t) => t.minQty && t.pricePerDay)
        .map((t) => ({ minQty: Number(t.minQty), pricePerDay: toPaise(t.pricePerDay) }))
        .sort((a, b) => a.minQty - b.minQty),
      damageChart: Object.fromEntries(Object.entries(damage).filter(([, v]) => v !== undefined)),
    };
  }
  const capacity = {
    ...(form.capacityMin !== '' ? { min: Number(form.capacityMin) } : {}),
    ...(form.capacityMax !== '' ? { max: Number(form.capacityMax) } : {}),
  };
  return {
    ...base,
    priceFrom: toPaise(form.priceFrom),
    priceTo: toPaise(form.priceTo || form.priceFrom),
    priceUnit: form.priceUnit,
    capacity,
    packages: form.packages
      .filter((p) => p.name.trim() && p.price)
      .map((p) => ({ name: p.name.trim(), price: toPaise(p.price), includes: list(p.includes) })),
  };
}

export function validateListing(form) {
  if (form.type === 'rental') {
    const min = Number(form.minDays) || 1;
    const max = Number(form.maxDays) || 30;
    if (max < min) return 'Maximum days must be at least the minimum days.';
    const price = Number(form.pricePerDay);
    for (const tier of form.bulkPricing) {
      if (!tier.minQty && !tier.pricePerDay) continue;
      if (Number(tier.minQty) < 2) return 'Bulk prices start from 2 units.';
      if (Number(tier.pricePerDay) >= price) return 'A bulk price should be lower than the normal price per day.';
    }
  } else if (form.priceTo && Number(form.priceTo) < Number(form.priceFrom)) {
    return 'The highest price must be at least the starting price.';
  }
  return null;
}

export function unitPriceFor(listing, qty) {
  const tiers = (listing?.bulkPricing ?? []).filter((t) => qty >= t.minQty).sort((a, b) => b.minQty - a.minQty);
  return tiers.length ? tiers[0].pricePerDay : (listing?.pricePerDay ?? 0);
}
