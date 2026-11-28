import { day, login, pay, register, startTestServer } from './helpers.js';

let ctx;
let api;
const s = {};

const photos = ['https://example.com/1.jpg', 'https://example.com/2.jpg', 'https://example.com/3.jpg'];
const KYC = [
  { kind: 'aadhaar', fileKey: 'kyc/aadhaar.pdf' },
  { kind: 'pan', fileKey: 'kyc/pan.pdf' },
  { kind: 'shop_photo', fileKey: 'kyc/shop.jpg' },
];

async function verifyAll(vendorId) {
  for (const { kind } of KYC) {
    await api
      .patch(`/api/v1/admin/vendors/${vendorId}/kyc/${kind}`)
      .set('Cookie', s.admin)
      .send({ verified: true })
      .expect(200);
  }
}

const address = {
  label: 'Home',
  line1: '12 Malviya Nagar',
  pincode: '302017',
  location: { lng: 75.8243, lat: 26.8549 },
};

beforeAll(async () => {
  ctx = await startTestServer();
  api = ctx.api;

  s.admin = (
    await register(api, { name: 'Admin', email: 'admin@test.in', role: 'admin', adminCode: 'test-admin-code' })
  ).cookies;
  s.vendor = (
    await register(api, { name: 'Ramesh', email: 'ramesh@test.in', role: 'vendor', businessName: 'Test Decor' })
  ).cookies;
  s.customer = (await register(api, { name: 'Priya', email: 'priya@test.in', phone: '9000000103' })).cookies;
  s.other = (await register(api, { name: 'Rohit', email: 'rohit@test.in' })).cookies;
});

afterAll(async () => {
  await ctx.stop();
});

describe('vendor onboarding', () => {
  test('admin cannot approve an incomplete vendor', async () => {
    const pending = await api.get('/api/v1/admin/vendors?status=pending').set('Cookie', s.admin).expect(200);
    s.vendorId = pending.body.data[0].id;
    const res = await api
      .patch(`/api/v1/admin/vendors/${s.vendorId}/status`)
      .set('Cookie', s.admin)
      .send({ status: 'approved' })
      .expect(409);
    expect(res.body.error.code).toBe('VENDOR_INCOMPLETE');
  });

  test('vendor completes the profile and gets approved', async () => {
    const applied = await api
      .post('/api/v1/vendors/apply')
      .set('Cookie', s.vendor)
      .send({
        businessName: 'Test Decor',
        vendorType: ['decor'],
        address: 'Raja Park, Jaipur',
        location: { lng: 75.827, lat: 26.896 },
        pan: 'ABCDE1234F',
        kycDocs: KYC,
        payout: { upiId: 'test@upi' },
      })
      .expect(200);
    expect(applied.body.data.panMasked).toBe('XXXXXX234F');

    const unverified = await api
      .patch(`/api/v1/admin/vendors/${s.vendorId}/status`)
      .set('Cookie', s.admin)
      .send({ status: 'approved' })
      .expect(409);
    expect(unverified.body.error.message).toMatch(/aadhaar verification/);
    await api
      .patch(`/api/v1/admin/vendors/${s.vendorId}/kyc/gst`)
      .set('Cookie', s.admin)
      .send({ verified: true })
      .expect(404);
    await verifyAll(s.vendorId);
    const kyc = await api.get(`/api/v1/admin/vendors/${s.vendorId}/kyc`).set('Cookie', s.admin).expect(200);
    expect(kyc.body.data.missingForApproval).toEqual([]);

    await api
      .patch(`/api/v1/admin/vendors/${s.vendorId}/status`)
      .set('Cookie', s.admin)
      .send({ status: 'approved' })
      .expect(200);
    await api.get('/api/v1/vendor/listings').set('Cookie', s.vendor).expect(200);
  });

  test('a customer who applies becomes a vendor on approval', async () => {
    const { cookies } = await register(api, { name: 'Suresh', email: 'suresh@test.in' });
    const applied = await api
      .post('/api/v1/vendors/apply')
      .set('Cookie', cookies)
      .send({
        businessName: 'Suresh Tents',
        vendorType: ['tent'],
        address: 'Sodala, Jaipur',
        location: { lng: 75.77, lat: 26.9 },
        kycDocs: KYC,
        payout: { bankLast4: '1234' },
      })
      .expect(201);
    await verifyAll(applied.body.data.id);
    await api
      .patch(`/api/v1/admin/vendors/${applied.body.data.id}/status`)
      .set('Cookie', s.admin)
      .send({ status: 'approved' })
      .expect(200);
    const relog = await login(api, { email: 'suresh@test.in', password: 'secret123', role: 'vendor' });
    expect(relog.res.status).toBe(200);
    expect(relog.user.vendorStatus).toBe('approved');
  });
});

describe('catalogue', () => {
  test('admin creates a category', async () => {
    const res = await api
      .post('/api/v1/admin/categories')
      .set('Cookie', s.admin)
      .send({ name: 'Backdrops', slug: 'backdrops', icon: '🌸' })
      .expect(201);
    s.categoryId = res.body.data.id;
  });

  test('listing validation runs in the route', async () => {
    const res = await api
      .post('/api/v1/vendor/listings')
      .set('Cookie', s.vendor)
      .send({ type: 'rental', categoryId: s.categoryId, title: 'No price' })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    await api.get('/api/v1/listings/not-an-id').expect(400);
  });

  test('a new listing waits for review, then goes live', async () => {
    const created = await api
      .post('/api/v1/vendor/listings')
      .set('Cookie', s.vendor)
      .send({
        type: 'rental',
        categoryId: s.categoryId,
        title: 'Floral Backdrop',
        quantity: 1,
        pricePerDay: 250000,
        depositPerUnit: 150000,
        images: [{ url: 'https://example.com/a.jpg' }],
        delivery: { available: true, baseFee: 35000 },
        setup: { available: true, fee: 50000 },
      })
      .expect(201);
    expect(created.body.data.status).toBe('pending_review');
    s.listingId = created.body.data.id;

    expect((await api.get('/api/v1/listings').expect(200)).body.data).toHaveLength(0);
    await api
      .patch(`/api/v1/admin/listings/${s.listingId}/status`)
      .set('Cookie', s.admin)
      .send({ status: 'active' })
      .expect(200);
  });

  test('quick add defaults quantity to 1', async () => {
    const quick = await api
      .post('/api/v1/vendor/listings')
      .set('Cookie', s.vendor)
      .send({ type: 'rental', categoryId: s.categoryId, title: 'LED Truss Stand', pricePerDay: 120000 })
      .expect(201);
    expect(quick.body.data.quantity).toBe(1);
  });

  test('search by distance, text and category counts', async () => {
    const near = await api.get('/api/v1/listings?lat=26.8549&lng=75.8243&radiusKm=15').expect(200);
    expect(near.body.data[0].location.coordinates).toHaveLength(2);
    expect(Array.isArray(near.body.data[0].bulkPricing)).toBe(true);
    expect(near.body.data).toHaveLength(1);
    expect(near.body.data[0].category).toBe('Backdrops');
    expect(near.body.data[0].distanceKm).toBeGreaterThan(0);
    expect(near.body.meta.total).toBe(1);

    expect((await api.get('/api/v1/listings?lat=28.6139&lng=77.209&radiusKm=15')).body.data).toHaveLength(0);
    expect((await api.get('/api/v1/listings?q=floral')).body.data).toHaveLength(1);
    expect((await api.get('/api/v1/categories')).body.data[0].listingCount).toBe(1);
  });
});

describe('cart, checkout and double booking', () => {
  const cartBody = (addressId) => ({
    items: [{ listingId: s.listingId, qty: 1 }],
    startDate: day(20),
    endDate: day(22),
    fulfilment: { delivery: true, setup: true },
    protection: true,
    eventAddressId: addressId,
  });

  test('cart prices follow section 7.1', async () => {
    const profile = await api
      .patch('/api/v1/users/me')
      .set('Cookie', s.customer)
      .send({ addresses: [address] })
      .expect(200);
    s.addressId = profile.body.data.addresses[0].id;
    const otherProfile = await api
      .patch('/api/v1/users/me')
      .set('Cookie', s.other)
      .send({ addresses: [address] })
      .expect(200);
    s.otherAddressId = otherProfile.body.data.addresses[0].id;

    const cart = await api.put('/api/v1/cart').set('Cookie', s.customer).send(cartBody(s.addressId)).expect(200);
    const { amounts } = cart.body.data.vendors[0];
    expect(amounts).toMatchObject({
      rent: 750000,
      deposit: 150000,
      deliveryFee: 38500,
      setupFee: 55000,
      protectionFee: 37500,
      convenienceFee: 15000,
      gst: Math.round((37500 + 15000 + 3500 + 5000) * 0.18),
    });
    expect(amounts.commission).toBeUndefined();
    expect(cart.body.data.totals.total).toBe(amounts.total);

    const burst = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        api
          .put('/api/v1/cart')
          .set('Cookie', s.customer)
          .send({ ...cartBody(s.addressId), protection: i % 2 === 0 }),
      ),
    );
    expect(burst.map((r) => r.status)).toEqual(Array(10).fill(200));
    await api.put('/api/v1/cart').set('Cookie', s.customer).send(cartBody(s.addressId)).expect(200);
  });

  test('checkout creates a booking awaiting payment with a Razorpay order', async () => {
    const first = await api.post('/api/v1/bookings/checkout').set('Cookie', s.customer).send({}).expect(201);
    const [booking] = first.body.data.bookings;
    expect(booking.bookingNo).toMatch(/^UR-\d{4}-\d{6}$/);
    expect(booking.status).toBe('awaiting_payment');
    expect(first.body.data.razorpayOrder).toMatchObject({
      amount: first.body.data.total,
      currency: 'INR',
      mode: 'fake',
    });
    s.bookingId = booking.id;

    const paid = await pay(api, s.customer, first.body.data.razorpayOrder.id);
    expect(paid.body.data.bookings[0].status).toBe('pending_vendor');

    const empty = await api.post('/api/v1/bookings/checkout').set('Cookie', s.customer).send({}).expect(400);
    expect(empty.body.error.code).toBe('CART_EMPTY');
  });

  test('vendor sees masked contacts until accepting', async () => {
    await api.put('/api/v1/cart').set('Cookie', s.other).send(cartBody(s.otherAddressId)).expect(200);
    const second = await api.post('/api/v1/bookings/checkout').set('Cookie', s.other).send({}).expect(201);
    s.secondId = second.body.data.bookings[0].id;
    s.secondTotal = second.body.data.total;
    await pay(api, s.other, second.body.data.razorpayOrder.id);

    const requests = await api.get('/api/v1/vendor/bookings?status=pending_vendor').set('Cookie', s.vendor).expect(200);
    expect(requests.body.data).toHaveLength(2);
    expect(requests.body.data[0].customer.phone).toBeNull();
    expect(requests.body.data[0].eventAddress.line1).toBeUndefined();

    const accepted = await api
      .post(`/api/v1/vendor/bookings/${s.bookingId}/accept`)
      .set('Cookie', s.vendor)
      .expect(200);
    expect(accepted.body.data.status).toBe('confirmed');
    expect(accepted.body.data.customer.phone).toBe('+919000000103');
  });

  test('the last unit cannot be accepted twice', async () => {
    const clash = await api.post(`/api/v1/vendor/bookings/${s.secondId}/accept`).set('Cookie', s.vendor).expect(409);
    expect(clash.body.error.code).toBe('BOOKING_UNAVAILABLE');

    const avail = await api
      .get(`/api/v1/listings/${s.listingId}/availability?startDate=${day(20)}&endDate=${day(23)}`)
      .expect(200);
    expect(avail.body.data.days.map((d) => d.free)).toEqual([0, 0, 0, 0, 1]);

    const rejected = await api
      .post(`/api/v1/vendor/bookings/${s.secondId}/reject`)
      .set('Cookie', s.vendor)
      .send({ reason: 'Already booked' })
      .expect(200);
    expect(rejected.body.data.cancellation.refundAmount).toBe(s.secondTotal);

    const refund = await ctx.models.Payment.findOne({ kind: 'refund', bookingId: s.secondId });
    expect(refund).toMatchObject({ amount: s.secondTotal, status: 'success' });
    expect(refund.razorpayId).toMatch(/^rfnd_/);
  });

  test('strangers cannot see a booking', async () => {
    const { cookies } = await register(api, { name: 'Stranger', email: 'stranger@test.in' });
    await api.get(`/api/v1/bookings/${s.bookingId}`).set('Cookie', cookies).expect(404);
  });

  test('cart accepts a start date plus days', async () => {
    const noStart = await api
      .put('/api/v1/cart')
      .set('Cookie', s.customer)
      .send({ items: [{ listingId: s.listingId, qty: 1 }], startDate: null, days: 2 })
      .expect(400);
    expect(noStart.body.error.code).toBe('DATES_REQUIRED');

    const cart = await api
      .put('/api/v1/cart')
      .set('Cookie', s.customer)
      .send({ items: [{ listingId: s.listingId, qty: 1 }], startDate: day(40), days: 2 })
      .expect(200);
    expect(cart.body.data.days).toBe(2);
    expect(cart.body.data.endDate.slice(0, 10)).toBe(day(41));
    expect(cart.body.data.vendors[0].amounts.rent).toBe(500000);
  });
});

describe('handover and disputes', () => {
  test('delivery needs 3 photos, then the customer confirms', async () => {
    await api
      .post(`/api/v1/vendor/bookings/${s.bookingId}/deliver`)
      .set('Cookie', s.vendor)
      .send({ photos: photos.slice(0, 2) })
      .expect(400);
    await api
      .post(`/api/v1/vendor/bookings/${s.bookingId}/deliver`)
      .set('Cookie', s.vendor)
      .send({ photos })
      .expect(200);
    const inUse = await api
      .post(`/api/v1/bookings/${s.bookingId}/confirm-delivery`)
      .set('Cookie', s.customer)
      .expect(200);
    expect(inUse.body.data.status).toBe('in_use');
  });

  test('a damaged return opens a claim that the customer can dispute, then admin splits', async () => {
    const returned = await api
      .post(`/api/v1/vendor/bookings/${s.bookingId}/return`)
      .set('Cookie', s.vendor)
      .send({ photos, condition: 'damaged', claimAmount: 80000, note: 'Frame cracked' })
      .expect(200);
    expect(returned.body.data.status).toBe('returned');
    expect(returned.body.data.damageClaim).toMatchObject({ amount: 80000, status: 'pending' });

    const disputed = await api
      .post(`/api/v1/bookings/${s.bookingId}/claim/dispute`)
      .set('Cookie', s.customer)
      .send({ message: 'This crack was there at delivery' })
      .expect(200);
    expect(disputed.body.data.status).toBe('disputed');

    const disputes = await api.get('/api/v1/admin/disputes').set('Cookie', s.admin).expect(200);
    const dispute = disputes.body.data[0];
    expect(dispute.claimAmount).toBe(80000);

    await api
      .post(`/api/v1/disputes/${dispute.id}/responses`)
      .set('Cookie', s.customer)
      .send({ message: 'It was already cracked' })
      .expect(200);

    const seen = await api.get(`/api/v1/bookings/${s.bookingId}/dispute`).set('Cookie', s.vendor).expect(200);
    expect(seen.body.data.id).toBe(dispute.id);
    expect(seen.body.data.viewerRole).toBe('vendor');
    expect(seen.body.data.responses.at(-1).by.name).toBeTruthy();

    const deposit = dispute.bookingId.amounts.deposit;
    await api
      .patch(`/api/v1/admin/disputes/${dispute.id}/resolve`)
      .set('Cookie', s.admin)
      .send({ customerShare: deposit, vendorShare: 1 })
      .expect(400);
    const resolved = await api
      .patch(`/api/v1/admin/disputes/${dispute.id}/resolve`)
      .set('Cookie', s.admin)
      .send({ customerShare: deposit / 2, vendorShare: deposit / 2, note: 'Split 50/50' })
      .expect(200);
    expect(resolved.body.data.booking.status).toBe('completed');
    expect(resolved.body.data.booking.depositRefund.amount).toBe(deposit / 2);
  });

  test('the deposit share is refunded and the payout waits for admin release', async () => {
    const depositRefund = await ctx.models.Payment.findOne({ kind: 'deposit_refund', bookingId: s.bookingId });
    expect(depositRefund.status).toBe('success');

    const pending = await api.get('/api/v1/admin/payouts').set('Cookie', s.admin).expect(200);
    expect(pending.body.data).toHaveLength(1);

    const month = day(20).slice(0, 7);
    const before = await api.get(`/api/v1/vendor/earnings?month=${month}`).set('Cookie', s.vendor).expect(200);
    expect(before.body.data.paid.bookings).toBe(0);

    const released = await api.post(`/api/v1/admin/payouts/${s.bookingId}/release`).set('Cookie', s.admin).expect(200);
    expect(released.body.data.payout).toMatchObject({ kind: 'payout', status: 'success' });
    expect(released.body.data.booking.payoutAt).toBeTruthy();
    await api.post(`/api/v1/admin/payouts/${s.bookingId}/release`).set('Cookie', s.admin).expect(409);
    await api.post(`/api/v1/admin/payouts/${s.secondId}/release`).set('Cookie', s.admin).expect(409);
  });

  test('earnings and admin summary reflect the completed booking', async () => {
    const month = day(20).slice(0, 7);
    const earnings = await api.get(`/api/v1/vendor/earnings?month=${month}`).set('Cookie', s.vendor).expect(200);
    expect(earnings.body.data.paid.bookings).toBe(1);
    expect(earnings.body.data.month).toMatchObject({ key: month, bookings: 1 });
    await api.get('/api/v1/vendor/earnings?month=2026-13').set('Cookie', s.vendor).expect(400);

    const summary = await api.get('/api/v1/admin/reports/summary').set('Cookie', s.admin).expect(200);
    expect(summary.body.data.openDisputes).toBe(0);
    expect(summary.body.data.bookingsByStatus.completed).toBe(1);
  });
});

describe('scheduled jobs', () => {
  test('an unanswered request auto-cancels after VENDOR_REPLY_TIMEOUT_MIN', async () => {
    const { runJobsOnce } = await import('../src/jobs/index.js');
    const { env } = await import('../src/config/env.js');

    await api
      .put('/api/v1/cart')
      .set('Cookie', s.other)
      .send({
        items: [{ listingId: s.listingId, qty: 1 }],
        startDate: day(60),
        endDate: day(61),
        eventAddressId: s.otherAddressId,
      })
      .expect(200);
    const res = await api.post('/api/v1/bookings/checkout').set('Cookie', s.other).send({}).expect(201);
    const id = res.body.data.bookings[0].id;
    await pay(api, s.other, res.body.data.razorpayOrder.id);

    const log = console.log;
    console.log = () => {};
    const early = await runJobsOnce(new Date(Date.now() + (env.VENDOR_REPLY_TIMEOUT_MIN - 1) * 60000));
    const late = await runJobsOnce(new Date(Date.now() + (env.VENDOR_REPLY_TIMEOUT_MIN + 1) * 60000));
    const again = await runJobsOnce(new Date(Date.now() + (env.VENDOR_REPLY_TIMEOUT_MIN + 2) * 60000));
    console.log = log;

    expect(early['auto-cancel-unanswered']).toBe(0);
    expect(late['auto-cancel-unanswered']).toBe(1);
    expect(again['auto-cancel-unanswered']).toBe(0);

    const booking = await ctx.models.Booking.findById(id);
    expect(booking.status).toBe('cancelled');
    expect(booking.cancellation.by).toBe('system');
    expect(booking.cancellation.refundAmount).toBe(booking.amounts.total);
    expect(
      await ctx.models.Payment.exists({ kind: 'refund', bookingId: id, amount: booking.amounts.total }),
    ).toBeTruthy();
  });

  test('a good return completes after PAYOUT_DELAY_MIN and refunds the deposit', async () => {
    const { runJobsOnce } = await import('../src/jobs/index.js');
    const { env } = await import('../src/config/env.js');
    const { Booking } = ctx.models;

    const base = await Booking.findById(s.bookingId).lean();
    const returnedAt = new Date();
    const doc = await Booking.create({
      ...base,
      _id: undefined,
      bookingNo: 'UR-TEST-000999',
      status: 'returned',
      handover: { ...base.handover, condition: 'good', returnedAt },
      depositRefund: undefined,
      payoutAt: undefined,
    });

    const log = console.log;
    console.log = () => {};
    const result = await runJobsOnce(new Date(returnedAt.getTime() + (env.PAYOUT_DELAY_MIN + 1) * 60000));
    console.log = log;

    expect(result['release-payouts-after-return']).toBe(1);
    const done = await Booking.findById(doc._id);
    expect(done.status).toBe('completed');
    expect(done.depositRefund.amount).toBe(done.amounts.deposit);
  });

  test('the cron expression is validated', async () => {
    const cron = (await import('node-cron')).default;
    expect(cron.validate('* * * * *')).toBe(true);
    expect(cron.validate('not a cron')).toBe(false);
  });
});
