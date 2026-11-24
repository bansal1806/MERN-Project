import { setTestEnv } from './helpers.js';

setTestEnv();

const { priceBooking } = await import('../src/services/pricing.js');
const { computeCancellation } = await import('../src/services/cancellation.js');
const { transition } = await import('../src/services/booking.js');
const { hashPassword, verifyPassword } = await import('../src/utils/password.js');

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
const oneDay = { startDate: '2026-12-24', endDate: '2026-12-24' };

describe('pricing', () => {
  test('bulk pricing applies at 10+ units', () => {
    expect(priceBooking({ lines: [{ listing, qty: 9 }], ...oneDay }).items[0].pricePerDay).toBe(10000);
    expect(priceBooking({ lines: [{ listing, qty: 10 }], ...oneDay }).items[0].pricePerDay).toBe(8000);
  });

  test('deposit is capped at the rent, with a ₹200 floor', () => {
    const { amounts } = priceBooking({ lines: [{ listing, qty: 1 }], ...oneDay });
    expect(amounts.rent).toBe(10000);
    expect(amounts.deposit).toBe(20000);
  });

  test('convenience fee stays between ₹29 and ₹199', () => {
    expect(priceBooking({ lines: [{ listing, qty: 1 }], ...oneDay }).amounts.convenienceFee).toBe(2900);
    const huge = priceBooking({ lines: [{ listing, qty: 50 }], startDate: '2026-12-01', endDate: '2026-12-30' });
    expect(huge.amounts.convenienceFee).toBe(19900);
  });

  test('rental days and quantity limits are enforced', () => {
    expect(() => priceBooking({ lines: [{ listing, qty: 51 }], ...oneDay })).toThrow(/Only 50 units/);
    expect(() => priceBooking({ lines: [{ listing: { ...listing, minDays: 2 }, qty: 1 }], ...oneDay })).toThrow(
      /2 to 30 days/,
    );
  });

  test('vendor payout is rent minus commission and the 2% gateway fee', () => {
    const { amounts } = priceBooking({ lines: [{ listing, qty: 1 }], ...oneDay, commissionRate: 0.12 });
    expect(amounts.commission).toBe(1200);
    expect(amounts.gatewayFee).toBe(200);
    expect(amounts.vendorPayout).toBe(8600);
  });
});

describe('cancellation policy (section 7.4)', () => {
  const start = new Date('2026-12-24T00:00:00Z');
  const booking = {
    status: 'confirmed',
    startDate: start,
    amounts: { rent: 100000, convenienceFee: 2900, deposit: 50000, total: 160000 },
  };
  const at = (hours) => new Date(start.getTime() - hours * 3600000);

  test('7+ days: full refund minus convenience fee', () => {
    expect(computeCancellation({ booking, by: 'customer', now: at(8 * 24) })).toEqual({
      refundAmount: 110000 - 2900 + 50000,
      vendorAmount: 0,
      creditAmount: 0,
    });
  });

  test('2 to 7 days: 75% back, vendor keeps 20% of rent', () => {
    expect(computeCancellation({ booking, by: 'customer', now: at(72) }).vendorAmount).toBe(20000);
  });

  test('under 48 hours: 25% back plus the deposit', () => {
    expect(computeCancellation({ booking, by: 'customer', now: at(10) }).refundAmount).toBe(27500 + 50000);
  });

  test('vendor cancelling gives the customer a ₹200 credit', () => {
    expect(computeCancellation({ booking, by: 'vendor' }).creditAmount).toBe(20000);
  });
});

describe('booking state machine', () => {
  const fresh = (status) => ({ status, statusHistory: [] });

  test('allowed moves update status and history', () => {
    const b = fresh('pending_vendor');
    transition(b, 'confirmed', null, 'ok');
    expect(b.status).toBe('confirmed');
    expect(b.statusHistory).toHaveLength(1);
  });

  test('illegal moves are rejected', () => {
    expect(() => transition(fresh('completed'), 'confirmed')).toThrow(/Cannot move/);
    expect(() => transition(fresh('pending_vendor'), 'delivered')).toThrow(/Cannot move/);
  });
});

describe('passwords', () => {
  test('bcrypt hashes verify and wrong passwords fail', async () => {
    const hash = await hashPassword('secret123');
    expect(hash).toMatch(/^\$2[aby]\$/);
    expect(await verifyPassword('secret123', hash)).toBe(true);
    expect(await verifyPassword('wrong', hash)).toBe(false);
    expect(await verifyPassword('secret123', undefined)).toBe(false);
  });
});
