import { bookAndPay, day, makeMarket, quiet, runRentalToReturn, startTestServer } from './helpers.js';

let ctx;
let api;
let m;

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
const PDF = Buffer.from('%PDF-1.4\n%test document for kyc upload\n');

beforeAll(async () => {
  ctx = await startTestServer();
  api = ctx.api;
  m = await makeMarket(ctx);
});

afterAll(async () => {
  await ctx.stop();
});

describe('admin settings', () => {
  test('admin reads and changes fees, and pricing follows', async () => {
    const before = await api.get('/api/v1/admin/settings').set('Cookie', m.admin).expect(200);
    expect(before.body.data.convenienceRate).toBe(0.02);

    await api.patch('/api/v1/admin/settings').set('Cookie', m.admin).send({ unknownKey: 1 }).expect(400);
    await api
      .patch('/api/v1/admin/settings')
      .set('Cookie', m.admin)
      .send({ convenienceMin: 5000, convenienceMax: 1000 })
      .expect(400);
    const changed = await api
      .patch('/api/v1/admin/settings')
      .set('Cookie', m.admin)
      .send({ convenienceMin: 5000 })
      .expect(200);
    expect(changed.body.data.convenienceMin).toBe(5000);

    const cart = await api
      .put('/api/v1/cart')
      .set('Cookie', m.customer)
      .send({ items: [{ listingId: m.listing.id, qty: 1 }], startDate: day(3), days: 1, eventAddressId: m.addressId })
      .expect(200);
    expect(cart.body.data.vendors[0].amounts.convenienceFee).toBe(5000);

    await api.post('/api/v1/admin/settings/reset').set('Cookie', m.admin).expect(200);
    const after = await api.get('/api/v1/cart').set('Cookie', m.customer).expect(200);
    expect(after.body.data.vendors[0].amounts.convenienceFee).toBe(2900);
    await api.get('/api/v1/admin/settings').set('Cookie', m.customer).expect(403);
  });
});

describe('coupons and credit', () => {
  test('admin creates a coupon and the customer sees the discount in the cart', async () => {
    await api
      .post('/api/v1/admin/coupons')
      .set('Cookie', m.admin)
      .send({ code: 'BAD', type: 'percent', value: 150 })
      .expect(400);
    const created = await api
      .post('/api/v1/admin/coupons')
      .set('Cookie', m.admin)
      .send({ code: 'xmas10', type: 'percent', value: 10, maxDiscount: 20000, usageLimit: 5 })
      .expect(201);
    expect(created.body.data.code).toBe('XMAS10');
    m.couponId = created.body.data.id;

    const cart = await api
      .put('/api/v1/cart')
      .set('Cookie', m.customer)
      .send({
        items: [{ listingId: m.listing.id, qty: 1 }],
        startDate: day(4),
        days: 1,
        eventAddressId: m.addressId,
        couponCode: 'xmas10',
      })
      .expect(200);
    const { totals } = cart.body.data;
    expect(totals.discount).toBeGreaterThan(0);
    expect(cart.body.data.couponError).toBeNull();

    const bad = await api
      .put('/api/v1/cart')
      .set('Cookie', m.customer)
      .send({ items: [{ listingId: m.listing.id, qty: 1 }], couponCode: 'NOPE' })
      .expect(200);
    expect(bad.body.data.couponError.code).toBe('COUPON_INVALID');
  });

  test('checkout applies the coupon once per user', async () => {
    const { bookingId } = await bookAndPay(ctx, m, { extra: { couponCode: 'XMAS10' } });
    const booking = await ctx.models.Booking.findById(bookingId);
    expect(booking.couponCode).toBe('XMAS10');
    expect(booking.amounts.discount).toBeGreaterThan(0);

    await api
      .put('/api/v1/cart')
      .set('Cookie', m.customer)
      .send({
        items: [{ listingId: m.listing.id, qty: 1 }],
        startDate: day(40),
        days: 1,
        eventAddressId: m.addressId,
        couponCode: 'XMAS10',
      })
      .expect(200);
    const again = await api.post('/api/v1/bookings/checkout').set('Cookie', m.customer).send({}).expect(400);
    expect(again.body.error.code).toBe('COUPON_INVALID');
    await api.put('/api/v1/cart').set('Cookie', m.customer).send({ items: [], couponCode: null }).expect(200);

    await api.delete(`/api/v1/admin/coupons/${m.couponId}`).set('Cookie', m.admin).expect(200);
    const list = await api.get('/api/v1/admin/coupons?active=false').set('Cookie', m.admin).expect(200);
    expect(list.body.data[0].usedCount).toBe(1);
  });

  test('vendor cancellation gives the customer credit, which pays for the next booking', async () => {
    const { bookingId } = await bookAndPay(ctx, m);
    await api.post(`/api/v1/vendor/bookings/${bookingId}/accept`).set('Cookie', m.vendor).expect(200);
    await api
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Cookie', m.vendor)
      .send({ reason: 'Truck broke down' })
      .expect(200);

    const me = await ctx.models.User.findById(m.customerUser.id);
    expect(me.creditBalance).toBe(20000);

    const { bookingId: next } = await bookAndPay(ctx, m, { extra: { useCredit: true } });
    const booking = await ctx.models.Booking.findById(next);
    expect(booking.amounts.creditUsed).toBe(20000);
    expect((await ctx.models.User.findById(m.customerUser.id)).creditBalance).toBe(0);
    const vendor = await ctx.models.Vendor.findById(m.vendorDoc._id);
    expect(vendor.strikes).toHaveLength(1);
  });

  test('a repeat customer gets 5% credit and the vendor pays 8% commission', async () => {
    const { bookingId } = await bookAndPay(ctx, m);
    await runRentalToReturn(ctx, m, bookingId);
    const photos = ['https://e.com/a.jpg', 'https://e.com/b.jpg', 'https://e.com/c.jpg'];
    await api
      .post(`/api/v1/vendor/bookings/${bookingId}/return`)
      .set('Cookie', m.vendor)
      .send({ photos, condition: 'good' })
      .expect(200);
    const { runJobsOnce } = await import('../src/jobs/index.js');
    await quiet(() => runJobsOnce(new Date(Date.now() + 3 * 24 * 3600 * 1000)));
    expect((await ctx.models.Booking.findById(bookingId)).status).toBe('completed');

    const { bookingId: second } = await bookAndPay(ctx, m);
    const repeat = await ctx.models.Booking.findById(second);
    expect(repeat.repeatCustomer).toBe(true);
    expect(repeat.amounts.commission).toBe(Math.round(repeat.amounts.rent * 0.08));

    await runRentalToReturn(ctx, m, second);
    await api
      .post(`/api/v1/vendor/bookings/${second}/return`)
      .set('Cookie', m.vendor)
      .send({ photos, condition: 'good' })
      .expect(200);
    const before = (await ctx.models.User.findById(m.customerUser.id)).creditBalance;
    await quiet(() => runJobsOnce(new Date(Date.now() + 3 * 24 * 3600 * 1000)));
    const after = (await ctx.models.User.findById(m.customerUser.id)).creditBalance;
    expect(after - before).toBe(Math.round(repeat.amounts.rent * 0.05));
  });
});

describe('admin tools', () => {
  test('users can be searched and blocked, which logs them out', async () => {
    const list = await api.get('/api/v1/admin/users?role=customer&q=priya').set('Cookie', m.admin).expect(200);
    expect(list.body.data[0].email).toMatch(/^customer-/);
    await api
      .patch(`/api/v1/admin/users/${m.customerUser.id}/status`)
      .set('Cookie', m.admin)
      .send({ isBlocked: true })
      .expect(200);
    await api.get('/api/v1/users/me').set('Cookie', m.customer).expect(401);
    await api
      .patch(`/api/v1/admin/users/${m.customerUser.id}/status`)
      .set('Cookie', m.admin)
      .send({ isBlocked: false })
      .expect(200);
    await api.get('/api/v1/users/me').set('Cookie', m.customer).expect(200);
  });

  test('featured listings need an end date and expire on their own', async () => {
    await api
      .patch(`/api/v1/admin/listings/${m.listing.id}/featured`)
      .set('Cookie', m.admin)
      .send({ isFeatured: true })
      .expect(400);
    await api
      .patch(`/api/v1/admin/listings/${m.listing.id}/featured`)
      .set('Cookie', m.admin)
      .send({ isFeatured: true, featuredUntil: day(1) })
      .expect(200);
    const { expireFeatured } = await import('../src/services/admin.js');
    expect(await expireFeatured(new Date(Date.now() + 3 * 24 * 3600 * 1000))).toBe(1);
  });

  test('new vendors get an operations check on their first bookings', async () => {
    const pending = await api.get('/api/v1/admin/bookings?opsCheck=pending').set('Cookie', m.admin).expect(200);
    expect(pending.body.data.length).toBeGreaterThan(0);
    const id = pending.body.data[0].id;
    await api
      .post(`/api/v1/admin/bookings/${id}/ops-check`)
      .set('Cookie', m.admin)
      .send({ note: 'Called the customer' })
      .expect(200);
    await api.post(`/api/v1/admin/bookings/${id}/ops-check`).set('Cookie', m.admin).send({}).expect(200);
  });

  test('reports that end today include the bookings made today', async () => {
    const get = (path) =>
      api
        .get(`/api/v1/admin/reports/${path}from=${day(-30)}&to=${day(0)}`)
        .set('Cookie', m.admin)
        .expect(200);
    const summary = (await get('summary?')).body.data;
    expect(summary.activeBookings).toBeGreaterThan(0);
    expect(summary.gmv).toBeGreaterThan(0);
    expect((await get('timeseries?interval=day&')).body.data.length).toBeGreaterThan(0);
    expect((await get('top-categories?')).body.data.length).toBeGreaterThan(0);
  });

  test('coupons and featured listings last until the end of their last day', async () => {
    const { Coupon, Listing } = await import('../src/models/index.js');
    const { evaluateCoupon } = await import('../src/services/coupon.js');
    const { expireFeatured } = await import('../src/services/admin.js');
    const lastDay = new Date('2030-01-10T00:00:00.000Z');
    const thatEvening = new Date('2030-01-10T18:00:00.000Z');
    const nextDay = new Date('2030-01-11T00:00:01.000Z');

    await Coupon.create({ code: 'LASTDAY', type: 'flat', value: 5000, validTo: lastDay });
    const used = await evaluateCoupon('LASTDAY', m.listing.id, 100000, thatEvening);
    expect(used.discount).toBe(5000);
    await expect(evaluateCoupon('LASTDAY', m.listing.id, 100000, nextDay)).rejects.toThrow('expired');

    await Listing.updateOne({ _id: m.listing.id }, { isFeatured: true, featuredUntil: lastDay });
    expect(await expireFeatured(thatEvening)).toBe(0);
    expect(await expireFeatured(nextDay)).toBe(1);
  });

  test('chart endpoints and the audit log work', async () => {
    const series = await api.get('/api/v1/admin/reports/timeseries?interval=day').set('Cookie', m.admin).expect(200);
    expect(series.body.data[0]).toEqual(
      expect.objectContaining({ period: expect.any(String), bookings: expect.any(Number) }),
    );
    const top = await api.get('/api/v1/admin/reports/top-categories').set('Cookie', m.admin).expect(200);
    expect(top.body.data[0].name).toMatch(/^Cat /);
    const logs = await api.get('/api/v1/admin/audit-logs?targetType=coupon').set('Cookie', m.admin).expect(200);
    expect(logs.body.data.map((l) => l.action)).toEqual(expect.arrayContaining(['coupon.create', 'coupon.deactivate']));
  });
});

describe('cache, docs and maps', () => {
  test('catalogue responses are cached and cleared when listings change', async () => {
    const first = await api.get('/api/v1/categories').expect(200);
    const second = await api.get('/api/v1/categories').expect(200);
    expect(first.headers['x-cache']).toBe('MISS');
    expect(second.headers['x-cache']).toBe('HIT');
    await api
      .patch(`/api/v1/vendor/listings/${m.listing.id}`)
      .set('Cookie', m.vendor)
      .send({ title: 'Renamed backdrop' })
      .expect(200);
    expect((await api.get('/api/v1/categories')).headers['x-cache']).toBe('MISS');
  });

  test('admins see inactive categories and can switch them back on', async () => {
    const created = await api
      .post('/api/v1/admin/categories')
      .set('Cookie', m.admin)
      .send({ name: 'Mehendi decor', slug: 'mehendi-decor', isActive: false })
      .expect(201);
    const publicList = await api.get('/api/v1/categories').expect(200);
    expect(publicList.body.data.map((c) => c.slug)).not.toContain('mehendi-decor');
    const adminList = await api.get('/api/v1/admin/categories').set('Cookie', m.admin).expect(200);
    expect(adminList.body.data.map((c) => c.slug)).toContain('mehendi-decor');
    await api.get('/api/v1/admin/categories').set('Cookie', m.vendor).expect(403);
    await api
      .patch(`/api/v1/admin/categories/${created.body.data.id}`)
      .set('Cookie', m.admin)
      .send({ isActive: true })
      .expect(200);
    const again = await api.get('/api/v1/categories').expect(200);
    expect(again.body.data.map((c) => c.slug)).toContain('mehendi-decor');
  });

  test('Swagger docs list the API', async () => {
    const res = await api.get('/api-docs.json').expect(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(res.body.paths['/api/v1/bookings/checkout'].post.requestBody).toBeDefined();
    expect(res.body.paths['/api/v1/admin/settings'].patch.description).toMatch(/admin/);
    expect(Object.keys(res.body.paths).length).toBeGreaterThan(80);
    await api.get('/api-docs/').expect(200);
  });

  test('geocoding is cached', async () => {
    const { setGeocoder } = await import('../src/services/geocode.js');
    let calls = 0;
    setGeocoder(async () => {
      calls += 1;
      return [{ label: 'Malviya Nagar, Jaipur', lat: 26.85, lng: 75.82 }];
    });
    const a = await api.get('/api/v1/geocode?q=Malviya Nagar').expect(200);
    const b = await api.get('/api/v1/geocode?q=malviya   nagar').expect(200);
    setGeocoder(null);
    expect(a.body.data.cached).toBe(false);
    expect(b.body.data.cached).toBe(true);
    expect(calls).toBe(1);
  });
});

describe('uploads', () => {
  test('images upload and are served back', async () => {
    const res = await api
      .post('/api/v1/uploads?purpose=listing')
      .set('Cookie', m.vendor)
      .attach('files', PNG, 'a.png')
      .expect(201);
    const [file] = res.body.data.files;
    expect(res.body.data.mode).toBe('local');
    const path = new URL(file.url).pathname;
    const served = await api.get(path).expect(200);
    expect(served.headers['content-type']).toBe('image/png');
  });

  test('wrong types, renamed executables and big files are rejected', async () => {
    const exe = await api
      .post('/api/v1/uploads?purpose=listing')
      .set('Cookie', m.vendor)
      .attach('files', Buffer.from('MZ fake executable padding......'), {
        filename: 'photo.png',
        contentType: 'image/png',
      })
      .expect(400);
    expect(exe.body.error.code).toBe('FILE_TYPE');

    const pdf = await api
      .post('/api/v1/uploads?purpose=listing')
      .set('Cookie', m.vendor)
      .attach('files', PDF, 'doc.pdf')
      .expect(400);
    expect(pdf.body.error.code).toBe('FILE_TYPE');

    const big = Buffer.concat([PNG, Buffer.alloc(6 * 1024 * 1024)]);
    const large = await api
      .post('/api/v1/uploads?purpose=listing')
      .set('Cookie', m.vendor)
      .attach('files', big, 'big.png')
      .expect(400);
    expect(large.body.error.code).toBe('FILE_TOO_LARGE');

    await api.post('/api/v1/uploads?purpose=listing').set('Cookie', m.vendor).expect(400);
    await api.post('/api/v1/uploads?purpose=weird').set('Cookie', m.vendor).attach('files', PNG, 'a.png').expect(400);
    await api.post('/api/v1/uploads?purpose=listing').attach('files', PNG, 'a.png').expect(401);
  });

  test('KYC files are private and only reachable through short-lived admin links', async () => {
    const res = await api
      .post('/api/v1/uploads?purpose=kyc')
      .set('Cookie', m.vendor)
      .attach('files', PDF, 'pan.pdf')
      .expect(201);
    const { fileKey } = res.body.data.files[0];
    expect(fileKey).toMatch(/^local:/);
    expect(res.body.data.files[0].url).toBeUndefined();

    await ctx.models.Vendor.updateOne({ _id: m.vendorDoc._id }, { kycDocs: [{ kind: 'pan', fileKey }] });
    await api.get(`/api/v1/admin/vendors/${m.vendorDoc._id}/kyc`).set('Cookie', m.vendor).expect(403);
    const kyc = await api.get(`/api/v1/admin/vendors/${m.vendorDoc._id}/kyc`).set('Cookie', m.admin).expect(200);
    const link = new URL(kyc.body.data.docs[0].url);
    await api.get(link.pathname + link.search).expect(200);
    await api.get(link.pathname).expect(403);
    await api.get(`${link.pathname}?expires=1&sig=${link.searchParams.get('sig')}`).expect(403);
  });

  test('direct-upload signing works and refuses KYC', async () => {
    const res = await api.post('/api/v1/uploads/sign').set('Cookie', m.vendor).send({ purpose: 'listing' }).expect(200);
    expect(res.body.data.mode).toBe('local');
    await api.post('/api/v1/uploads/sign').set('Cookie', m.vendor).send({ purpose: 'kyc' }).expect(400);
  });
});
