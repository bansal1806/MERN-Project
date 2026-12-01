import { bookAndPay, createAccount, day, makeMarket, pay, startTestServer } from './helpers.js';

const photos = ['https://e.com/1.jpg', 'https://e.com/2.jpg', 'https://e.com/3.jpg'];
const HOUR = 3600 * 1000;

let ctx;
let api;
let m;

beforeAll(async () => {
  ctx = await startTestServer();
  api = ctx.api;
  m = await makeMarket(ctx);
});

afterAll(async () => {
  await ctx.stop();
});

const call = (method, path, cookies, body) => api[method](`/api/v1${path}`).set('Cookie', cookies).send(body);
const cancel = (id, cookies = m.vendor) => call('post', `/bookings/${id}/cancel`, cookies, { reason: 'Truck broke' });
const creditOf = async () => (await ctx.models.User.findById(m.customerUser.id)).creditBalance;
const refundsFor = (bookingId) => ctx.models.Payment.countDocuments({ bookingId, kind: 'refund' });

async function acceptedBooking() {
  const { bookingId } = await bookAndPay(ctx, m);
  await call('post', `/vendor/bookings/${bookingId}/accept`, m.vendor).expect(200);
  return bookingId;
}

async function paidService() {
  const requirement = await call('post', '/requirements', m.customer, {
    eventType: 'Stage',
    eventDate: day(60),
    location: { lng: 75.8243, lat: 26.8549 },
    address: 'Malviya Nagar',
  }).expect(201);
  const quote = await call('post', `/requirements/${requirement.body.data.requirement.id}/quotes`, m.vendor, {
    amount: 1000000,
  }).expect(201);
  const accepted = await call('post', `/quotes/${quote.body.data.id}/accept`, m.customer, {}).expect(201);
  await pay(api, m.customer, accepted.body.data.razorpayOrder.id);
  return accepted.body.data.booking.id;
}

describe('searching by date', () => {
  const search = (from, to) => api.get(`/api/v1/listings?startDate=${day(from)}&endDate=${day(to)}`);

  test('refuses reversed and very long ranges', async () => {
    await search(10, 5).expect(400);
    await search(1, 120).expect(400);
    await search(5, 5).expect(200);
  });
});

describe('vendor cancellations', () => {
  test('two requests together send only one refund, one credit and one strike', async () => {
    const id = await acceptedBooking();
    const before = await creditOf();
    const results = await Promise.all([cancel(id), cancel(id)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);

    expect(await refundsFor(id)).toBe(1);
    expect((await creditOf()) - before).toBe(20000);
    const vendor = await ctx.models.Vendor.findById(m.vendorDoc._id);
    expect(vendor.strikes.filter((s) => String(s.bookingId) === id)).toHaveLength(1);
  });

  test('a cancelled booking can never also be marked as delivered', async () => {
    const id = await acceptedBooking();
    const [cancelled, delivered] = await Promise.all([
      cancel(id),
      call('post', `/vendor/bookings/${id}/deliver`, m.vendor, { photos }),
    ]);
    expect([cancelled.status, delivered.status].sort()).toEqual([200, 409]);
    const booking = await ctx.models.Booking.findById(id);
    expect(booking.status).toBe(cancelled.status === 200 ? 'cancelled' : 'delivered');
    expect(await refundsFor(id)).toBe(cancelled.status === 200 ? 1 : 0);
  });

  test('rejecting twice together refunds only once', async () => {
    const { bookingId } = await bookAndPay(ctx, m);
    const reject = () => call('post', `/vendor/bookings/${bookingId}/reject`, m.vendor, { reason: 'Out of stock' });
    const results = await Promise.all([reject(), reject()]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await refundsFor(bookingId)).toBe(1);
  });

  test('an unpaid advance is removed, but a vendor who was already paid cannot cancel', async () => {
    const payouts = (bookingId) => ctx.models.Payment.countDocuments({ bookingId, kind: 'payout' });

    await ctx.models.Vendor.updateOne({ _id: m.vendorDoc._id }, { strikes: [], status: 'approved' });
    const unpaid = await paidService();
    expect(await payouts(unpaid)).toBe(1);
    await cancel(unpaid).expect(200);
    expect(await payouts(unpaid)).toBe(0);

    const paid = await paidService();
    await call('post', `/admin/payouts/${paid}/release`, m.admin).expect(200);
    const refused = await cancel(paid).expect(409);
    expect(refused.body.error.code).toBe('PAYOUT_ALREADY_SENT');
    expect((await ctx.models.Booking.findById(paid)).status).toBe('confirmed');
    expect(await refundsFor(paid)).toBe(0);
  });

  test('releasing an advance and cancelling together never does both', async () => {
    await ctx.models.Vendor.updateOne({ _id: m.vendorDoc._id }, { strikes: [], status: 'approved' });
    const id = await paidService();
    const [cancelled, released] = await Promise.all([
      cancel(id),
      call('post', `/admin/payouts/${id}/release`, m.admin),
    ]);
    const sent = await ctx.models.Payment.exists({ bookingId: id, kind: 'payout', status: 'success' });
    const { status } = await ctx.models.Booking.findById(id);
    expect([cancelled.status, released.status].filter((s) => s === 200)).toHaveLength(1);
    expect(Boolean(sent)).toBe(status === 'confirmed');
  });

  test('too many cancellations suspend the vendor, pause their listings and tell them', async () => {
    const strike = { at: new Date(), bookingId: m.listing._id };
    await ctx.models.Vendor.updateOne({ _id: m.vendorDoc._id }, { strikes: [strike, strike], status: 'approved' });
    await cancel(await acceptedBooking()).expect(200);

    const vendor = await ctx.models.Vendor.findById(m.vendorDoc._id);
    expect(vendor).toMatchObject({ status: 'suspended', statusReason: expect.stringContaining('3 cancellations') });
    expect((await ctx.models.Listing.findById(m.listing.id)).status).toBe('paused');
    expect(
      await ctx.models.Notification.exists({ userId: m.vendorUser.id, title: 'Vendor account suspended' }),
    ).not.toBeNull();

    await ctx.models.Vendor.updateOne({ _id: m.vendorDoc._id }, { strikes: [], status: 'approved' });
    await ctx.models.Listing.updateOne({ _id: m.listing.id }, { status: 'active' });
  });
});

describe('reporting a problem', () => {
  const reportBy = async (id) => {
    const one = await call('get', `/bookings/${id}`, m.customer).expect(200);
    const list = await call('get', '/bookings?limit=50', m.customer).expect(200);
    expect(list.body.data.find((b) => b.id === id).reportBy).toBe(one.body.data.reportBy);
    return one.body.data.reportBy;
  };
  const report = (bookingId) =>
    call('post', '/disputes', m.customer, { bookingId, reason: 'quality', message: 'Not as promised', evidence: [] });

  test('rentals get 2 hours and services get 48, counted from when the customer confirms', async () => {
    const rental = await acceptedBooking();
    expect(await reportBy(rental)).toBeNull();
    await call('post', `/vendor/bookings/${rental}/deliver`, m.vendor, { photos }).expect(200);
    const { handover } = await ctx.models.Booking.findById(rental);
    expect(await reportBy(rental)).toBe(new Date(handover.deliveredAt.getTime() + 2 * HOUR).toISOString());

    const service = await paidService();
    await call('post', `/vendor/bookings/${service}/deliver`, m.vendor, {}).expect(200);
    await call('post', `/bookings/${service}/confirm-delivery`, m.customer).expect(200);
    const { handover: done } = await ctx.models.Booking.findById(service);
    expect(await reportBy(service)).toBe(new Date(done.customerConfirmedAt.getTime() + 48 * HOUR).toISOString());

    const ago = (hours) => ({ 'handover.customerConfirmedAt': new Date(Date.now() - hours * HOUR) });
    await ctx.models.Booking.updateOne({ _id: service }, ago(49));
    await report(service).expect(409);
    await ctx.models.Booking.updateOne({ _id: service }, ago(47));
    await report(service).expect(201);
    expect(await reportBy(service)).toBeNull();
  });
});

describe('pausing listings', () => {
  const path = () => `/vendor/listings/${m.listing.id}`;
  const vendorSets = (status) => call('patch', path(), m.vendor, { status });
  const adminSets = (status, reason) =>
    call('patch', `/admin/listings/${m.listing.id}/status`, m.admin, { status, reason });

  test('vendors can undo their own pause, but not one made by an admin', async () => {
    const own = await vendorSets('paused').expect(200);
    expect(own.body.data.pausedBy).toBe('vendor');
    await vendorSets('active').expect(200);

    const paused = await adminSets('paused', 'Photos need updating').expect(200);
    expect(paused.body.data).toMatchObject({ pausedBy: 'admin', statusReason: 'Photos need updating' });
    const refused = await vendorSets('active').expect(409);
    expect(refused.body.error.code).toBe('PAUSED_BY_TEAM');
    await vendorSets('paused').expect(409);
    await call('delete', path(), m.vendor).expect(409);
    await call('patch', path(), m.vendor, { description: 'New photos added', pausedBy: 'vendor' }).expect(200);
    await vendorSets('active').expect(409);

    const live = await adminSets('active').expect(200);
    expect(live.body.data.status).toBe('active');
    expect(live.body.data.pausedBy).toBeUndefined();
    await vendorSets('paused').expect(200);
    await vendorSets('active').expect(200);
  });

  test('a rejected listing cannot be made live by pausing it first', async () => {
    await adminSets('rejected', 'Not allowed').expect(200);
    await call('delete', path(), m.vendor).expect(409);
    await vendorSets('active').expect(409);
    await adminSets('active').expect(200);
  });

  test('vendors cannot undo a pause caused by low ratings', async () => {
    await ctx.models.Listing.updateOne({ _id: m.listing.id }, { status: 'paused', pausedBy: 'system' });
    await vendorSets('active').expect(409);
    await adminSets('active').expect(200);
  });
});

describe('blocked dates', () => {
  test('vendors can unblock their own dates, but not another vendor’s', async () => {
    const path = `/vendor/listings/${m.listing.id}/blocks`;
    const blocked = async () => {
      const query = `startDate=${day(150)}&endDate=${day(151)}`;
      const res = await call('get', `/vendor/listings/${m.listing.id}/availability?${query}`, m.vendor).expect(200);
      return res.body.data.days.slice(0, 2).map((d) => d.blocked > 0);
    };
    await call('post', path, m.vendor, { dates: [day(150), day(151)] }).expect(201);
    await call('post', path, m.vendor, { dates: [day(150)] }).expect(201);
    expect(await blocked()).toEqual([true, true]);

    const other = await makeMarket(ctx);
    await call('post', `${path}/remove`, other.vendor, { dates: [day(150)] }).expect(404);
    await call('post', `${path}/remove`, m.customer, { dates: [day(150)] }).expect(403);
    const removed = await call('post', `${path}/remove`, m.vendor, { dates: [day(150)] }).expect(200);
    expect(removed.body.data.removed).toBe(2);
    expect(await blocked()).toEqual([false, true]);
  });
});

describe('editing coupons', () => {
  test('coupons can be switched back on, changed and have their limits removed', async () => {
    const created = await call('post', '/admin/coupons', m.admin, {
      code: 'EDITME',
      type: 'flat',
      value: 50000,
      maxDiscount: 10000,
      usageLimit: 5,
      validTo: day(10),
      description: 'Old text',
    }).expect(201);
    const { id } = created.body.data;
    const edit = (body, status = 200) => call('patch', `/admin/coupons/${id}`, m.admin, body).expect(status);

    await call('delete', `/admin/coupons/${id}`, m.admin).expect(200);
    expect((await edit({ isActive: true })).body.data.isActive).toBe(true);

    await edit({ type: 'percent' }, 400);
    await edit({ value: -1 }, 400);
    await ctx.models.Coupon.updateOne({ _id: id }, { usedCount: 3 });
    const { data } = (
      await edit({
        type: 'percent',
        value: 15,
        maxDiscount: null,
        usageLimit: null,
        validTo: null,
        description: null,
        minOrder: 0,
        code: 'CHANGED',
      })
    ).body;
    expect(data).toMatchObject({ code: 'EDITME', type: 'percent', value: 15, usedCount: 3, perUserLimit: 1 });
    for (const key of ['maxDiscount', 'usageLimit', 'validTo', 'description']) expect(data[key]).toBeUndefined();
    await edit({ value: 150 }, 400);
    await call('patch', `/admin/coupons/${id}`, m.customer, { value: 90 }).expect(403);
  });
});

describe('saved address', () => {
  test('is returned with the signed-in account, so browsing can use it', async () => {
    const me = await call('get', '/auth/me', m.customer).expect(200);
    expect(me.body.data.user.addresses[0].location.coordinates).toEqual([75.8243, 26.8549]);
    expect(JSON.stringify(me.body)).not.toMatch(/passwordHash/);
  });
});

describe('deleting admin accounts', () => {
  const remove = (cookies) => call('delete', '/users/me', cookies);

  test('the last admin who can log in is always kept', async () => {
    await ctx.models.User.updateMany({ role: 'admin' }, { isBlocked: true });
    const boss = await createAccount(ctx, { name: 'Boss', email: 'boss@controls.in', role: 'admin' });
    const refused = await remove(boss.cookies).expect(409);
    expect(refused.body.error.code).toBe('LAST_ADMIN');

    const { createAdminAccount } = await import('../src/services/accounts.js');
    await createAdminAccount({ name: 'Never logged in', email: 'new@controls.in' });
    await remove(boss.cookies).expect(409);

    const second = await createAccount(ctx, { name: 'Second', email: 'second@controls.in', role: 'admin' });
    const results = await Promise.all([remove(boss.cookies), remove(second.cookies)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      await ctx.models.User.countDocuments({
        role: 'admin',
        status: 'active',
        isBlocked: false,
        mustChangePassword: false,
      }),
    ).toBe(1);
  });
});
