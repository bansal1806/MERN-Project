import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.MONGO_URI ??= 'mongodb://unused';
process.env.JWT_ACCESS_SECRET ??= 'test-secret-that-is-long-enough-for-zod-check';
process.env.NODE_ENV = 'test';

const { priceBooking } = await import('../src/services/pricing.js');
const { computeCancellation } = await import('../src/services/cancellation.js');

const listing = {
  _id: 'l1',
  title: 'Lights',
  quantity: 50,
  pricePerDay: 10000,
  depositPerUnit: 50000,
  minDays: 1,
  maxDays: 30,
  bulkPricing: [{ minQty: 10, pricePerDay: 8000 }],
  delivery: { available: false },
  setup: { available: false },
  images: [],
};

test('bulk pricing applies at 10+ units', () => {
  const small = priceBooking({ lines: [{ listing, qty: 9 }], startDate: '2026-12-24', endDate: '2026-12-24' });
  const bulk = priceBooking({ lines: [{ listing, qty: 10 }], startDate: '2026-12-24', endDate: '2026-12-24' });
  assert.equal(small.items[0].pricePerDay, 10000);
  assert.equal(bulk.items[0].pricePerDay, 8000);
});

test('deposit is capped at the rent, with a ₹200 floor', () => {
  const priced = priceBooking({ lines: [{ listing, qty: 1 }], startDate: '2026-12-24', endDate: '2026-12-24' });
  assert.equal(priced.amounts.rent, 10000);
  assert.equal(priced.amounts.deposit, 20000);
});

test('convenience fee stays between ₹29 and ₹199', () => {
  const tiny = priceBooking({ lines: [{ listing, qty: 1 }], startDate: '2026-12-24', endDate: '2026-12-24' });
  assert.equal(tiny.amounts.convenienceFee, 2900);
  const huge = priceBooking({ lines: [{ listing, qty: 50 }], startDate: '2026-12-01', endDate: '2026-12-30' });
  assert.equal(huge.amounts.convenienceFee, 19900);
});

test('cancellation refunds follow the policy table', () => {
  const start = new Date('2026-12-24T00:00:00Z');
  const booking = {
    status: 'confirmed',
    startDate: start,
    amounts: { rent: 100000, convenienceFee: 2900, deposit: 50000, total: 160000 },
  };
  const at = (hours) => new Date(start.getTime() - hours * 3600000);

  assert.deepEqual(computeCancellation({ booking, by: 'customer', now: at(8 * 24) }), {
    refundAmount: 110000 - 2900 + 50000,
    vendorAmount: 0,
    creditAmount: 0,
  });
  assert.equal(computeCancellation({ booking, by: 'customer', now: at(72) }).vendorAmount, 20000);
  assert.equal(computeCancellation({ booking, by: 'customer', now: at(10) }).refundAmount, 27500 + 50000);
  assert.equal(computeCancellation({ booking, by: 'vendor' }).creditAmount, 20000);
});
