import { describe, expect, it } from 'vitest';
import { toEditorForm, toListingBody, unitPriceFor, validateListing } from '../utils/listingForm';

describe('listing form helpers', () => {
  it('turns a rental form into an API body in paise with sorted bulk tiers', () => {
    const form = {
      ...toEditorForm(null),
      categoryId: 'cat1',
      title: '  Chiavari chair  ',
      tags: 'wedding, , gold ',
      quantity: '200',
      pricePerDay: '60',
      depositPerUnit: '100',
      minDays: '1',
      maxDays: '7',
      deliveryBaseFee: '500',
      deliveryFeePerKm: '20',
      setupAvailable: true,
      setupFee: '1500',
      bulkPricing: [
        { minQty: '100', pricePerDay: '45' },
        { minQty: '50', pricePerDay: '50' },
        { minQty: '', pricePerDay: '' },
      ],
      damageMinor: '50',
      damageMajor: '',
      damageTotalLoss: '1200',
    };
    const body = toListingBody(form, [{ url: 'https://img/1.jpg', publicId: 'p1' }, { fileKey: 'x' }], {
      includeType: true,
    });
    expect(body).toMatchObject({
      type: 'rental',
      title: 'Chiavari chair',
      tags: ['wedding', 'gold'],
      quantity: 200,
      pricePerDay: 6000,
      depositPerUnit: 10000,
      maxDays: 7,
      delivery: { available: true, baseFee: 50000, feePerKm: 2000 },
      setup: { available: true, fee: 150000 },
      images: [{ url: 'https://img/1.jpg', publicId: 'p1' }],
    });
    expect(body.bulkPricing).toEqual([
      { minQty: 50, pricePerDay: 5000 },
      { minQty: 100, pricePerDay: 4500 },
    ]);
    expect(body.damageChart).toEqual({ minor: 5000, totalLoss: 120000 });
  });

  it('leaves the type out when editing', () => {
    const body = toListingBody({ ...toEditorForm(null), pricePerDay: '10' }, [], { includeType: false });
    expect(body).not.toHaveProperty('type');
  });

  it('builds service packages and capacity', () => {
    const form = {
      ...toEditorForm({ type: 'service' }),
      priceFrom: '25000',
      priceTo: '',
      capacityMax: '500',
      packages: [
        { name: 'Silver', price: '30000', includes: 'stage, lights' },
        { name: '', price: '', includes: '' },
      ],
    };
    const body = toListingBody(form, [], { includeType: true });
    expect(body).toMatchObject({ priceFrom: 2500000, priceTo: 2500000, capacity: { max: 500 } });
    expect(body.packages).toEqual([{ name: 'Silver', price: 3000000, includes: ['stage', 'lights'] }]);
  });

  it('round-trips an existing listing back into the form', () => {
    const form = toEditorForm({
      type: 'rental',
      categoryId: { id: 'c9', name: 'Seating' },
      title: 'Sofa',
      pricePerDay: 150000,
      bulkPricing: [{ minQty: 5, pricePerDay: 120000 }],
      damageChart: { minor: 20000 },
      delivery: { available: false },
    });
    expect(form).toMatchObject({
      categoryId: 'c9',
      pricePerDay: '1500',
      deliveryAvailable: false,
      bulkPricing: [{ minQty: '5', pricePerDay: '1200' }],
      damageMinor: '200',
    });
  });

  it('catches bad day limits and bulk prices', () => {
    const base = { ...toEditorForm(null), pricePerDay: '100' };
    expect(validateListing({ ...base, minDays: '5', maxDays: '2' })).toMatch(/Maximum days/);
    expect(validateListing({ ...base, bulkPricing: [{ minQty: '1', pricePerDay: '80' }] })).toMatch(/from 2 units/);
    expect(validateListing({ ...base, bulkPricing: [{ minQty: '10', pricePerDay: '120' }] })).toMatch(/lower/);
    expect(validateListing({ ...base, bulkPricing: [{ minQty: '10', pricePerDay: '80' }] })).toBeNull();
    expect(validateListing({ ...toEditorForm({ type: 'service' }), priceFrom: '500', priceTo: '100' })).toMatch(
      /highest price/,
    );
  });

  it('picks the best bulk price for the quantity', () => {
    const listing = {
      pricePerDay: 6000,
      bulkPricing: [
        { minQty: 50, pricePerDay: 5000 },
        { minQty: 100, pricePerDay: 4500 },
      ],
    };
    expect(unitPriceFor(listing, 10)).toBe(6000);
    expect(unitPriceFor(listing, 50)).toBe(5000);
    expect(unitPriceFor(listing, 150)).toBe(4500);
    expect(unitPriceFor({ pricePerDay: 100 }, 5)).toBe(100);
  });
});
