import {
  bookAndPay,
  createAccount,
  day,
  makeMarket,
  pay,
  quiet,
  register,
  runRentalToReturn,
  startTestServer,
} from './helpers.js';

let ctx;
let api;
let m;
const s = {};

beforeAll(async () => {
  ctx = await startTestServer();
  api = ctx.api;
  m = await makeMarket(ctx);
});

afterAll(async () => {
  await ctx.stop();
});

const requirementBody = (extra = {}) => ({
  eventType: 'Wedding tent',
  eventDate: day(20),
  guests: 200,
  budgetMin: 4000000,
  budgetMax: 8000000,
  details: 'Shamiana for 200 guests with stage',
  address: 'Mansarovar, Jaipur',
  location: { lng: 75.77, lat: 26.86 },
  ...extra,
});

describe('organisations', () => {
  test('a customer creates one organiser profile with GST details', async () => {
    await api
      .post('/api/v1/organisations')
      .set('Cookie', m.customer)
      .send({ name: 'JKLU Fest', type: 'college', gstin: 'bad' })
      .expect(400);
    const res = await api
      .post('/api/v1/organisations')
      .set('Cookie', m.customer)
      .send({ name: 'JKLU Fest Committee', type: 'college', gstin: '08ABCDE1234F1Z5', billingAddress: 'JKLU, Jaipur' })
      .expect(201);
    expect(res.body.data.gstin).toBe('08ABCDE1234F1Z5');
    await api
      .post('/api/v1/organisations')
      .set('Cookie', m.customer)
      .send({ name: 'Again', type: 'college' })
      .expect(409);
    const patched = await api
      .patch('/api/v1/organisations/me')
      .set('Cookie', m.customer)
      .send({ billingEmail: 'fest@jklu.edu.in' })
      .expect(200);
    expect(patched.body.data.billingEmail).toBe('fest@jklu.edu.in');
  });
});

describe('requirements and quotes', () => {
  test('posting a requirement notifies nearby vendors', async () => {
    const res = await api.post('/api/v1/requirements').set('Cookie', m.customer).send(requirementBody()).expect(201);
    expect(res.body.data.notifiedVendors).toBe(1);
    s.requirementId = res.body.data.requirement.id;
    await api.post('/api/v1/requirements').set('Cookie', m.vendor).send(requirementBody()).expect(403);
  });

  test('the vendor sees it and quotes once', async () => {
    const open = await api.get('/api/v1/requirements').set('Cookie', m.vendor).expect(200);
    expect(open.body.data[0]).toMatchObject({ id: s.requirementId, eventType: 'Wedding tent' });
    expect(open.body.data[0].distanceKm).toBeGreaterThan(0);

    const quote = await api
      .post(`/api/v1/requirements/${s.requirementId}/quotes`)
      .set('Cookie', m.vendor)
      .send({ amount: 7000000, message: 'Includes stage and lights' })
      .expect(201);
    s.quoteId = quote.body.data.id;
    await api
      .post(`/api/v1/requirements/${s.requirementId}/quotes`)
      .set('Cookie', m.vendor)
      .send({ amount: 1000 })
      .expect(409);
  });

  test('counter-offers alternate and stop after 3 rounds', async () => {
    const counter = (cookies, amount, expected = 200) =>
      api.post(`/api/v1/quotes/${s.quoteId}/counter`).set('Cookie', cookies).send({ amount }).expect(expected);

    await counter(m.vendor, 6900000, 409);
    await counter(m.customer, 5500000);
    const early = await api.post(`/api/v1/quotes/${s.quoteId}/accept`).set('Cookie', m.customer).send({}).expect(409);
    expect(early.body.error.code).toBe('WAITING_FOR_VENDOR');
    await counter(m.vendor, 6200000);
    await counter(m.customer, 6000000);
    const limit = await counter(m.vendor, 6100000, 409);
    expect(limit.body.error.code).toBe('MAX_ROUNDS');

    const mine = await api.get('/api/v1/requirements/mine').set('Cookie', m.customer).expect(200);
    expect(mine.body.data[0].quotes[0].rounds).toHaveLength(4);
  });

  test('after the last counter-offer the vendor can agree, which does not count as another one', async () => {
    const agree = (cookies) => api.post(`/api/v1/quotes/${s.quoteId}/agree`).set('Cookie', cookies);
    const stranger = await createAccount(ctx, {
      name: 'Other vendor',
      email: 'other-quote-vendor@t.in',
      role: 'vendor',
      businessName: 'Other Co',
    });
    await agree(m.customer).expect(403);
    await agree(stranger.cookies).expect(404);

    const results = await Promise.all([agree(m.vendor), agree(m.vendor)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const { rounds } = results.find((r) => r.status === 200).body.data;
    expect(rounds).toHaveLength(5);
    expect(rounds[4]).toMatchObject({ by: 'vendor', amount: 6000000, agreed: true });

    const notice = await ctx.models.Notification.findOne({
      userId: m.customerUser.id,
      title: 'Your price was agreed',
    });
    expect(notice.link).toBe(`/requirements/${s.requirementId}`);
    const again = await api
      .post(`/api/v1/quotes/${s.quoteId}/counter`)
      .set('Cookie', m.customer)
      .send({ amount: 5000000 })
      .expect(409);
    expect(again.body.error.code).toBe('PRICE_AGREED');
  });

  test('either side can decline an open quote, even while waiting, and the other side is told', async () => {
    const open = async () => {
      const posted = await api
        .post('/api/v1/requirements')
        .set('Cookie', m.customer)
        .send(requirementBody())
        .expect(201);
      const quote = await api
        .post(`/api/v1/requirements/${posted.body.data.requirement.id}/quotes`)
        .set('Cookie', m.vendor)
        .send({ amount: 100000 })
        .expect(201);
      return { id: quote.body.data.id, requirementId: posted.body.data.requirement.id };
    };
    const decline = (id, cookies) => api.post(`/api/v1/quotes/${id}/reject`).set('Cookie', cookies);

    const first = await open();
    await api.post(`/api/v1/quotes/${first.id}/agree`).set('Cookie', m.vendor).expect(409);
    await api.post(`/api/v1/quotes/${first.id}/counter`).set('Cookie', m.customer).send({ amount: 90000 }).expect(200);
    await decline(first.id, m.admin).expect(404);
    await decline(first.id, m.customer).expect(200);
    await decline(first.id, m.customer).expect(409);
    await api.post(`/api/v1/quotes/${first.id}/agree`).set('Cookie', m.vendor).expect(409);
    expect(await ctx.models.Notification.exists({ userId: m.vendorUser.id, title: 'Quote declined' })).not.toBeNull();

    const second = await open();
    await decline(second.id, m.vendor).expect(200);
    expect(await ctx.models.Notification.exists({ userId: m.customerUser.id, title: 'Quote declined' })).not.toBeNull();
    await api.post(`/api/v1/quotes/${second.id}/accept`).set('Cookie', m.customer).send({}).expect(409);

    const third = await open();
    const race = await Promise.all([
      decline(third.id, m.vendor),
      api.post(`/api/v1/quotes/${third.id}/accept`).set('Cookie', m.customer).send({}),
    ]);
    expect(race.filter((r) => r.status < 300)).toHaveLength(1);
    const saved = await ctx.models.Quote.findById(third.id);
    const booked = await ctx.models.Booking.exists({ quoteId: third.id });
    expect(saved.status).toBe(booked ? 'accepted' : 'rejected');

    await ctx.models.Booking.deleteMany({ quoteId: third.id });
    const extra = [first, second, third].map((q) => q.requirementId);
    await ctx.models.Requirement.deleteMany({ _id: { $in: extra } });
    await ctx.models.Quote.deleteMany({ requirementId: { $in: extra } });
  });

  test('the customer can accept once the vendor has agreed to their price', async () => {
    const res = await api
      .post(`/api/v1/quotes/${s.quoteId}/accept`)
      .set('Cookie', m.customer)
      .send({ payment: 'advance' })
      .expect(201);
    const { booking, razorpayOrder } = res.body.data;
    expect(booking.source).toBe('quote');
    expect(booking.status).toBe('awaiting_payment');
    expect(booking.amounts.rent).toBe(6000000);
    expect(booking.amounts.commission).toBe(Math.round(6000000 * 0.08));
    expect(razorpayOrder.amount).toBe(Math.round(booking.amounts.total * 0.3));
    expect(booking.organisationId).toBeTruthy();
    s.serviceBookingId = booking.id;
    s.order = razorpayOrder;

    await api
      .post(`/api/v1/requirements/${s.requirementId}/quotes`)
      .set('Cookie', m.vendor)
      .send({ amount: 5000 })
      .expect(404);
  });

  test('paying the advance confirms the booking and queues the vendor advance', async () => {
    const paid = await pay(api, m.customer, s.order.id);
    expect(paid.body.data.bookings[0].status).toBe('confirmed');

    const advance = await ctx.models.Payment.findOne({
      kind: 'payout',
      bookingId: s.serviceBookingId,
      stage: 'advance',
    });
    expect(advance.amount).toBeGreaterThan(0);
    const released = await api
      .post(`/api/v1/admin/payouts/${s.serviceBookingId}/release`)
      .set('Cookie', m.admin)
      .expect(200);
    expect(released.body.data.payouts.map((p) => p.stage)).toEqual(['advance']);
  });

  test('balance is paid after the service and the final payout follows', async () => {
    await api
      .post(`/api/v1/vendor/bookings/${s.serviceBookingId}/deliver`)
      .set('Cookie', m.vendor)
      .send({})
      .expect(200);
    await api.post(`/api/v1/bookings/${s.serviceBookingId}/confirm-delivery`).set('Cookie', m.customer).expect(200);

    const { runJobsOnce } = await import('../src/jobs/index.js');
    const later = new Date(Date.now() + 3 * 24 * 3600 * 1000);
    await quiet(() => runJobsOnce(later));
    expect((await ctx.models.Booking.findById(s.serviceBookingId)).status).toBe('in_use');

    const balance = await api
      .post(`/api/v1/bookings/${s.serviceBookingId}/pay-balance`)
      .set('Cookie', m.customer)
      .expect(200);
    const order = balance.body.data.razorpayOrder;
    expect(order.stage).toBe('balance');
    await pay(api, m.customer, order.id);
    await api.post(`/api/v1/bookings/${s.serviceBookingId}/pay-balance`).set('Cookie', m.customer).expect(409);

    await quiet(() => runJobsOnce(later));
    const done = await ctx.models.Booking.findById(s.serviceBookingId);
    expect(done.status).toBe('completed');
    expect(done.payment.paidAmount).toBe(done.amounts.total);

    const final = await api
      .post(`/api/v1/admin/payouts/${s.serviceBookingId}/release`)
      .set('Cookie', m.admin)
      .expect(200);
    const advance = await ctx.models.Payment.findOne({
      kind: 'payout',
      bookingId: s.serviceBookingId,
      stage: 'advance',
    });
    expect(final.body.data.payouts[0].amount + advance.amount).toBe(done.amounts.vendorPayout);
  });

  test('requirements expire with their quotes', async () => {
    const res = await api
      .post('/api/v1/requirements')
      .set('Cookie', m.customer)
      .send(requirementBody({ eventDate: day(2) }))
      .expect(201);
    const reqId = res.body.data.requirement.id;
    const quote = await api
      .post(`/api/v1/requirements/${reqId}/quotes`)
      .set('Cookie', m.vendor)
      .send({ amount: 10000 })
      .expect(201);
    const { expireQuotes } = await import('../src/services/quote.js');
    await expireQuotes(new Date(Date.now() + 5 * 24 * 3600 * 1000));
    expect((await ctx.models.Quote.findById(quote.body.data.id)).status).toBe('expired');
    expect((await ctx.models.Requirement.findById(reqId)).status).toBe('closed');
  });

  test('customers can reject a quote', async () => {
    const res = await api
      .post('/api/v1/requirements')
      .set('Cookie', m.customer)
      .send(requirementBody({ eventDate: day(30) }))
      .expect(201);
    const reqId = res.body.data.requirement.id;
    const quote = await api
      .post(`/api/v1/requirements/${reqId}/quotes`)
      .set('Cookie', m.vendor)
      .send({ amount: 10000 })
      .expect(201);
    await api.post(`/api/v1/quotes/${quote.body.data.id}/reject`).set('Cookie', m.customer).expect(200);
    await api
      .post(`/api/v1/quotes/${quote.body.data.id}/counter`)
      .set('Cookie', m.vendor)
      .send({ amount: 9000 })
      .expect(409);
  });
});

describe('reviews', () => {
  test('only a completed booking can be reviewed, once', async () => {
    const { bookingId } = await bookAndPay(ctx, m);
    await api.post('/api/v1/reviews').set('Cookie', m.customer).send({ bookingId, rating: 5 }).expect(409);

    const done = await api
      .post('/api/v1/reviews')
      .set('Cookie', m.customer)
      .send({ bookingId: s.serviceBookingId, rating: 4, text: 'Great tent' })
      .expect(201);
    expect(done.body.data.vendorRating).toEqual({ ratingAvg: 4, ratingCount: 1 });
    const one = await api.get(`/api/v1/bookings/${s.serviceBookingId}`).set('Cookie', m.customer).expect(200);
    expect(one.body.data.reviewed).toBe(true);
    const mine = await api.get('/api/v1/bookings').set('Cookie', m.customer).expect(200);
    expect(mine.body.data.find((b) => b.id === s.serviceBookingId).reviewed).toBe(true);
    await api
      .post('/api/v1/reviews')
      .set('Cookie', m.customer)
      .send({ bookingId: s.serviceBookingId, rating: 5 })
      .expect(409);
    await api
      .post('/api/v1/reviews')
      .set('Cookie', m.customer)
      .send({ bookingId: s.serviceBookingId, rating: 6 })
      .expect(400);

    const list = await api.get(`/api/v1/vendors/${m.vendorDoc._id}/reviews`).expect(200);
    expect(list.body.data[0]).toMatchObject({ rating: 4, text: 'Great tent', customer: { name: 'Priya' } });
    const page = await api.get(`/api/v1/vendors/${m.vendorDoc._id}`).expect(200);
    expect(page.body.data.reviews).toHaveLength(1);
  });

  test('a rating under 3.0 after 10 reviews pauses the listings', async () => {
    const { Booking, Review } = ctx.models;
    const base = await Booking.findById(s.serviceBookingId).lean();
    const fakes = [];
    for (let i = 0; i < 9; i += 1) {
      fakes.push({ ...base, _id: undefined, bookingNo: `UR-FAKE-${i}`, status: 'completed' });
    }
    const created = await Booking.insertMany(fakes);
    await Review.insertMany(
      created
        .slice(0, 8)
        .map((b) => ({ bookingId: b._id, customerId: base.customerId, vendorId: base.vendorId, rating: 1 })),
    );

    const res = await api
      .post('/api/v1/reviews')
      .set('Cookie', m.customer)
      .send({ bookingId: created[8].id, rating: 1 })
      .expect(201);
    expect(res.body.data.vendorRating.ratingCount).toBe(10);
    expect(res.body.data.quality.action).toBe('paused');
    expect((await ctx.models.Listing.findById(m.listing.id)).status).toBe('paused');
    expect((await ctx.models.Vendor.findById(m.vendorDoc._id)).flaggedForReview).toBe(true);
  });
});

describe('GST invoice', () => {
  test('parties can download a PDF invoice once paid', async () => {
    const res = await api
      .get(`/api/v1/bookings/${s.serviceBookingId}/invoice`)
      .set('Cookie', m.customer)
      .buffer(true)
      .parse((r, cb) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toMatch(/INV-/);
    expect(res.body.subarray(0, 5).toString()).toBe('%PDF-');

    const stranger = await register(api, { name: 'Stranger', email: 'stranger@svc.in' });
    await api.get(`/api/v1/bookings/${s.serviceBookingId}/invoice`).set('Cookie', stranger.cookies).expect(404);
  });

  test('unpaid bookings have no invoice', async () => {
    await ctx.models.Listing.updateOne({ _id: m.listing.id }, { status: 'active' });
    await api
      .put('/api/v1/cart')
      .set('Cookie', m.customer)
      .send({ items: [{ listingId: m.listing.id, qty: 1 }], startDate: day(70), days: 1, eventAddressId: m.addressId })
      .expect(200);
    const res = await api.post('/api/v1/bookings/checkout').set('Cookie', m.customer).send({}).expect(201);
    await api.get(`/api/v1/bookings/${res.body.data.bookings[0].id}/invoice`).set('Cookie', m.customer).expect(409);
  });
});

describe('rental claims', () => {
  test('protection pays the claim, so the customer gets the whole deposit back', async () => {
    await ctx.models.Listing.updateOne({ _id: m.listing.id }, { status: 'active' });
    const { bookingId } = await bookAndPay(ctx, m, { extra: { protection: true } });
    const photos = await runRentalToReturn(ctx, m, bookingId);
    const returned = await api
      .post(`/api/v1/vendor/bookings/${bookingId}/return`)
      .set('Cookie', m.vendor)
      .send({ photos, condition: 'damaged', claimItems: [{ listingId: m.listing.id, level: 'major' }] })
      .expect(200);
    expect(returned.body.data.damageClaim.amount).toBe(30000);

    const accepted = await api.post(`/api/v1/bookings/${bookingId}/claim/accept`).set('Cookie', m.customer).expect(200);
    expect(accepted.body.data.status).toBe('completed');
    expect(accepted.body.data.amounts.protectionPayout).toBe(30000);
    expect(accepted.body.data.depositRefund.amount).toBe(accepted.body.data.amounts.deposit);
    await api.post(`/api/v1/bookings/${bookingId}/claim/accept`).set('Cookie', m.customer).expect(409);
  });

  test('without protection the claim comes out of the deposit, and no reply means accepted', async () => {
    const { bookingId } = await bookAndPay(ctx, m, { extra: { protection: false } });
    const photos = await runRentalToReturn(ctx, m, bookingId);
    await api.post(`/api/v1/vendor/bookings/${bookingId}/return`).set('Cookie', m.vendor).send({ photos }).expect(200);
    await api
      .post(`/api/v1/vendor/bookings/${bookingId}/condition`)
      .set('Cookie', m.vendor)
      .send({ condition: 'damaged', claimAmount: 20000, note: 'Torn cloth' })
      .expect(200);
    await api
      .post(`/api/v1/vendor/bookings/${bookingId}/condition`)
      .set('Cookie', m.vendor)
      .send({ condition: 'good' })
      .expect(409);

    const { runJobsOnce } = await import('../src/jobs/index.js');
    await quiet(() => runJobsOnce(new Date(Date.now() + 3 * 24 * 3600 * 1000)));
    const booking = await ctx.models.Booking.findById(bookingId);
    expect(booking.status).toBe('completed');
    expect(booking.damageClaim.autoAccepted).toBe(true);
    expect(booking.depositRefund.amount).toBe(booking.amounts.deposit - 20000);
  });

  test('a claim is capped by the deposit and protection', async () => {
    const { bookingId } = await bookAndPay(ctx, m, { extra: { protection: false } });
    const photos = await runRentalToReturn(ctx, m, bookingId);
    const res = await api
      .post(`/api/v1/vendor/bookings/${bookingId}/return`)
      .set('Cookie', m.vendor)
      .send({ photos, condition: 'damaged', claimAmount: 99999999 })
      .expect(400);
    expect(res.body.error.code).toBe('CLAIM_INVALID');
  });

  test('missing items must be reported within 2 hours of delivery', async () => {
    const { bookingId } = await bookAndPay(ctx, m);
    await runRentalToReturn(ctx, m, bookingId);
    await ctx.models.Booking.updateOne(
      { _id: bookingId },
      { 'handover.deliveredAt': new Date(Date.now() - 3 * 3600 * 1000) },
    );
    const late = await api
      .post('/api/v1/disputes')
      .set('Cookie', m.customer)
      .send({ bookingId, reason: 'missing_item' })
      .expect(409);
    expect(late.body.error.code).toBe('REPORT_WINDOW_CLOSED');
    const damage = await api
      .post('/api/v1/disputes')
      .set('Cookie', m.customer)
      .send({ bookingId, reason: 'damage' })
      .expect(409);
    expect(damage.body.error.code).toBe('USE_DAMAGE_CLAIM');
  });

  test('a no-show can be refunded in full by admin', async () => {
    const { bookingId } = await bookAndPay(ctx, m);
    await api.post(`/api/v1/vendor/bookings/${bookingId}/accept`).set('Cookie', m.vendor).expect(200);
    await api.post('/api/v1/disputes').set('Cookie', m.customer).send({ bookingId, reason: 'no_show' }).expect(409);
    await ctx.models.Booking.updateOne({ _id: bookingId }, { startDate: new Date(Date.now() - 3600 * 1000) });
    const dispute = await api
      .post('/api/v1/disputes')
      .set('Cookie', m.customer)
      .send({ bookingId, reason: 'no_show' })
      .expect(201);
    const resolved = await api
      .patch(`/api/v1/admin/disputes/${dispute.body.data.id}/resolve`)
      .set('Cookie', m.admin)
      .send({ refundAll: true, note: 'Vendor never came' })
      .expect(200);
    expect(resolved.body.data.booking.status).toBe('cancelled');
    const refund = await ctx.models.Payment.findOne({ kind: 'refund', bookingId });
    expect(refund.amount).toBe(resolved.body.data.booking.amounts.total);
  });

  test('reminders go out the day before delivery and pickup', async () => {
    const { bookingId } = await bookAndPay(ctx, m);
    await api.post(`/api/v1/vendor/bookings/${bookingId}/accept`).set('Cookie', m.vendor).expect(200);
    const booking = await ctx.models.Booking.findById(bookingId);
    const { sendReminders } = await import('../src/services/booking.js');
    const sent = await sendReminders(new Date(booking.startDate.getTime() - 12 * 3600 * 1000));
    expect(sent).toBeGreaterThanOrEqual(1);
    expect(await sendReminders(new Date(booking.startDate.getTime() - 11 * 3600 * 1000))).toBe(0);
  });
});
