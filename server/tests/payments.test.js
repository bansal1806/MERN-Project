import { day, pay, register, startTestServer } from './helpers.js';

let ctx;
let api;
let gw;
const s = {};

async function checkoutOne(cookies) {
  await api
    .put('/api/v1/cart')
    .set('Cookie', cookies)
    .send({
      items: [{ listingId: s.listingId, qty: 1 }],
      startDate: day(s.offset),
      endDate: day(s.offset),
      eventAddressId: s.addressId,
    })
    .expect(200);
  s.offset += 3;
  const res = await api.post('/api/v1/bookings/checkout').set('Cookie', cookies).send({}).expect(201);
  return { bookingId: res.body.data.bookings[0].id, order: res.body.data.razorpayOrder, total: res.body.data.total };
}

function webhookBody(event, entity) {
  return JSON.stringify({ event, created_at: Date.now(), payload: { payment: { entity } } });
}

function sendWebhook(raw, { secret = gw.FAKE_WEBHOOK_SECRET, eventId } = {}) {
  const req = api
    .post('/api/v1/payments/webhook')
    .set('Content-Type', 'application/json')
    .set('X-Razorpay-Signature', gw.hmac(raw, secret));
  if (eventId) req.set('X-Razorpay-Event-Id', eventId);
  return req.send(raw);
}

beforeAll(async () => {
  ctx = await startTestServer();
  api = ctx.api;
  gw = await import('../src/services/gateway.js');
  const { Category, Listing, Vendor } = ctx.models;

  s.admin = (
    await register(api, { name: 'Admin', email: 'admin@pay.in', role: 'admin', adminCode: 'test-admin-code' })
  ).cookies;
  const vendor = await register(api, {
    name: 'Ramesh',
    email: 'ramesh@pay.in',
    role: 'vendor',
    businessName: 'Pay Decor',
  });
  s.vendor = vendor.cookies;
  const vendorDoc = await Vendor.findOneAndUpdate(
    { businessName: 'Pay Decor' },
    {
      status: 'approved',
      vendorType: ['decor'],
      address: 'Raja Park',
      location: { type: 'Point', coordinates: [75.827, 26.896] },
    },
    { returnDocument: 'after' },
  );
  const category = await Category.create({ name: 'Lights', slug: 'lights' });
  const listing = await Listing.create({
    vendorId: vendorDoc._id,
    type: 'rental',
    categoryId: category._id,
    title: 'Fairy Lights',
    quantity: 20,
    pricePerDay: 150000,
    depositPerUnit: 80000,
    location: { type: 'Point', coordinates: [75.82, 26.85] },
    status: 'active',
    approvedAt: new Date(),
  });
  s.listingId = listing.id;
  s.offset = 10;

  const customer = await register(api, { name: 'Priya', email: 'priya@pay.in' });
  s.customer = customer.cookies;
  const profile = await api
    .patch('/api/v1/users/me')
    .set('Cookie', s.customer)
    .send({ addresses: [{ line1: '12 Malviya Nagar', location: { lng: 75.82, lat: 26.85 } }] })
    .expect(200);
  s.addressId = profile.body.data.addresses[0].id;
  s.intruder = (await register(api, { name: 'Intruder', email: 'intruder@pay.in' })).cookies;
});

afterAll(async () => {
  gw.setGateway(gw.getGateway());
  await ctx.stop();
});

describe('signature verification', () => {
  test('a tampered signature is rejected with 400 and the booking stays unpaid', async () => {
    const { bookingId, order } = await checkoutOne(s.customer);
    const res = await api
      .post('/api/v1/payments/verify')
      .set('Cookie', s.customer)
      .send({ razorpay_order_id: order.id, razorpay_payment_id: 'pay_x', razorpay_signature: 'a'.repeat(64) })
      .expect(400);
    expect(res.body.error.code).toBe('INVALID_SIGNATURE');
    expect((await ctx.models.Booking.findById(bookingId)).status).toBe('awaiting_payment');
    s.unpaid = { bookingId, order };
  });

  test("another customer cannot pay someone else's order", async () => {
    await pay(api, s.intruder, s.unpaid.order.id, 404);
  });

  test('a valid signature marks the booking paid and verifying twice is harmless', async () => {
    const first = await pay(api, s.customer, s.unpaid.order.id);
    expect(first.body.data.alreadyPaid).toBe(false);
    expect(first.body.data.bookings[0].status).toBe('pending_vendor');

    const again = await pay(api, s.customer, s.unpaid.order.id);
    expect(again.body.data.alreadyPaid).toBe(true);

    const booking = await ctx.models.Booking.findById(s.unpaid.bookingId);
    expect(booking.payment.paymentId).toMatch(/^pay_test_/);
    const charge = await ctx.models.Payment.findOne({ kind: 'charge', razorpayOrderId: s.unpaid.order.id });
    expect(charge.status).toBe('success');
  });

  test('booking detail lists its payments', async () => {
    const res = await api.get(`/api/v1/bookings/${s.unpaid.bookingId}`).set('Cookie', s.customer).expect(200);
    expect(res.body.data.payments.map((p) => p.kind)).toContain('charge');
  });
});

describe('webhook', () => {
  test('rejects a bad signature', async () => {
    const raw = webhookBody('payment.captured', { id: 'pay_w', order_id: 'order_x' });
    const res = await sendWebhook(raw, { secret: 'wrong-secret' }).expect(400);
    expect(res.body.error.code).toBe('INVALID_SIGNATURE');
  });

  test('payment.captured pays the booking once, even if sent twice', async () => {
    const { bookingId, order } = await checkoutOne(s.customer);
    const raw = webhookBody('payment.captured', { id: 'pay_webhook_1', order_id: order.id, amount: order.amount });

    const first = await sendWebhook(raw, { eventId: 'evt_1' }).expect(200);
    expect(first.body.data.result).toBe('paid 1 booking(s)');
    const dup = await sendWebhook(raw, { eventId: 'evt_1' }).expect(200);
    expect(dup.body.data.duplicate).toBe(true);
    const sameEventNewId = await sendWebhook(raw, { eventId: 'evt_2' }).expect(200);
    expect(sameEventNewId.body.data.result).toBe('already paid');

    expect((await ctx.models.Booking.findById(bookingId)).status).toBe('pending_vendor');
    expect(
      await ctx.models.Payment.countDocuments({ kind: 'charge', razorpayOrderId: order.id, status: 'success' }),
    ).toBe(1);

    const log = await api.get('/api/v1/admin/webhooks').set('Cookie', s.admin).expect(200);
    expect(log.body.data.map((e) => e.eventId)).toEqual(expect.arrayContaining(['evt_1', 'evt_2']));
  });

  test('payment.failed marks the charge failed and keeps the booking awaiting payment', async () => {
    const { bookingId, order } = await checkoutOne(s.customer);
    await sendWebhook(webhookBody('payment.failed', { id: 'pay_fail', order_id: order.id }), {
      eventId: 'evt_fail',
    }).expect(200);
    expect((await ctx.models.Payment.findOne({ razorpayOrderId: order.id })).status).toBe('failed');
    expect((await ctx.models.Booking.findById(bookingId)).status).toBe('awaiting_payment');
    s.failed = { bookingId, order };
  });

  test('refund.processed confirms a pending refund', async () => {
    const { Payment } = ctx.models;
    await Payment.create({ kind: 'refund', amount: 100, razorpayId: 'rfnd_pending_1', status: 'created' });
    const raw = JSON.stringify({
      event: 'refund.processed',
      payload: { refund: { entity: { id: 'rfnd_pending_1' } } },
    });
    const res = await sendWebhook(raw, { eventId: 'evt_refund' }).expect(200);
    expect(res.body.data.result).toBe('refund confirmed');
    expect((await Payment.findOne({ razorpayId: 'rfnd_pending_1' })).status).toBe('success');
  });
});

describe('refunds and expiry', () => {
  test('customer cancelling 7+ days ahead gets rent + fees back minus the convenience fee', async () => {
    const { bookingId, order, total } = await checkoutOne(s.customer);
    await pay(api, s.customer, order.id);
    const res = await api
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Cookie', s.customer)
      .send({ reason: 'Plans changed' })
      .expect(200);
    expect(res.body.data.cancellation.refundAmount).toBe(total);

    const refund = await ctx.models.Payment.findOne({ kind: 'refund', bookingId });
    expect(refund).toMatchObject({ status: 'success', amount: total });
  });

  test('cancelling an unpaid booking refunds nothing', async () => {
    const res = await api
      .post(`/api/v1/bookings/${s.failed.bookingId}/cancel`)
      .set('Cookie', s.customer)
      .send({ reason: 'Never paid' })
      .expect(200);
    expect(res.body.data.cancellation.refundAmount).toBe(0);
    expect(await ctx.models.Payment.exists({ kind: 'refund', bookingId: s.failed.bookingId })).toBeNull();
  });

  test('unpaid checkouts expire after PAYMENT_TIMEOUT_MIN', async () => {
    const { runJobsOnce } = await import('../src/jobs/index.js');
    const { env } = await import('../src/config/env.js');
    const { bookingId } = await checkoutOne(s.customer);

    const log = console.log;
    console.log = () => {};
    const result = await runJobsOnce(new Date(Date.now() + (env.PAYMENT_TIMEOUT_MIN + 1) * 60000));
    console.log = log;

    expect(result['expire-unpaid-checkouts']).toBeGreaterThanOrEqual(1);
    expect((await ctx.models.Booking.findById(bookingId)).status).toBe('cancelled');
  });

  test('a failed refund is recorded as failed instead of crashing', async () => {
    const { bookingId, order } = await checkoutOne(s.customer);
    await pay(api, s.customer, order.id);

    const original = gw.getGateway();
    gw.setGateway({ ...original, refund: async () => Promise.reject(new Error('gateway down')) });
    try {
      await api
        .post(`/api/v1/vendor/bookings/${bookingId}/reject`)
        .set('Cookie', s.vendor)
        .send({ reason: 'Not available' })
        .expect(200);
    } finally {
      gw.setGateway(original);
    }
    const refund = await ctx.models.Payment.findOne({ kind: 'refund', bookingId });
    expect(refund.status).toBe('failed');
    expect(refund.raw.error).toBe('gateway down');
  });

  test('if the gateway cannot create an order, checkout fails and the cart comes back', async () => {
    const original = gw.getGateway();
    gw.setGateway({ ...original, createOrder: async () => Promise.reject(new Error('down')) });
    await api
      .put('/api/v1/cart')
      .set('Cookie', s.customer)
      .send({
        items: [{ listingId: s.listingId, qty: 2 }],
        startDate: day(80),
        endDate: day(80),
        eventAddressId: s.addressId,
      })
      .expect(200);
    try {
      const res = await api.post('/api/v1/bookings/checkout').set('Cookie', s.customer).send({}).expect(502);
      expect(res.body.error.code).toBe('PAYMENT_GATEWAY_ERROR');
    } finally {
      gw.setGateway(original);
    }
    const cart = await api.get('/api/v1/cart').set('Cookie', s.customer).expect(200);
    expect(cart.body.data.items[0].qty).toBe(2);
  });
});

describe('dev simulation and admin views', () => {
  test('the fake gateway can simulate a payment locally', async () => {
    const { order } = await checkoutOne(s.customer);
    const res = await api
      .post('/api/v1/payments/dev/simulate')
      .set('Cookie', s.customer)
      .send({ orderId: order.id })
      .expect(200);
    expect(res.body.data.status).toBe('success');
  });

  test('simulation is refused when a real gateway is configured', async () => {
    const original = gw.getGateway();
    gw.setGateway({ ...original, mode: 'razorpay' });
    try {
      await api
        .post('/api/v1/payments/dev/simulate')
        .set('Cookie', s.customer)
        .send({ orderId: 'order_x' })
        .expect(404);
    } finally {
      gw.setGateway(original);
    }
  });

  test('admin can filter the payments record', async () => {
    const charges = await api
      .get('/api/v1/admin/payments?kind=charge&status=success')
      .set('Cookie', s.admin)
      .expect(200);
    expect(charges.body.data.length).toBeGreaterThanOrEqual(3);
    expect(charges.body.data.every((p) => p.kind === 'charge' && p.status === 'success')).toBe(true);
    await api.get('/api/v1/admin/payments').set('Cookie', s.customer).expect(403);
  });
});
