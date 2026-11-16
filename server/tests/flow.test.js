import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { startTestServer } from './setup.js';

let ctx;
let api;

const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

async function login(phone, name) {
  const sent = await api.post('/api/v1/auth/otp/send').send({ phone }).expect(200);
  const res = await api
    .post('/api/v1/auth/otp/verify')
    .send({ phone, otp: sent.body.data.devOtp, name, consent: true })
    .expect(200);
  return { token: res.body.data.accessToken, user: res.body.data.user, cookie: res.headers['set-cookie'] };
}

const as = (token) => ({ Authorization: `Bearer ${token}` });

before(async () => {
  ctx = await startTestServer();
  api = request(ctx.app);
});

after(async () => {
  await ctx.stop();
});

const state = {};

test('health check and 404 format', async () => {
  const health = await api.get('/api/v1/health').expect(200);
  assert.equal(health.body.data.db, 'connected');
  const missing = await api.get('/api/v1/nope').expect(404);
  assert.deepEqual(Object.keys(missing.body), ['success', 'message', 'error']);
  assert.equal(missing.body.error.code, 'NOT_FOUND');
});

test('OTP login: wrong code, consent, refresh, rate limit', async () => {
  const phone = '9876500001';
  await api.post('/api/v1/auth/otp/send').send({ phone: '12345' }).expect(400);

  const sent = await api.post('/api/v1/auth/otp/send').send({ phone }).expect(200);
  const wrong = sent.body.data.devOtp === '000000' ? '111111' : '000000';
  const bad = await api.post('/api/v1/auth/otp/verify').send({ phone, otp: wrong, consent: true }).expect(400);
  assert.equal(bad.body.error.code, 'OTP_INVALID');

  const noConsent = await api.post('/api/v1/auth/otp/verify').send({ phone, otp: sent.body.data.devOtp }).expect(400);
  assert.equal(noConsent.body.error.code, 'CONSENT_REQUIRED');

  const second = await api.post('/api/v1/auth/otp/send').send({ phone }).expect(200);
  const ok = await api
    .post('/api/v1/auth/otp/verify')
    .send({ phone, otp: second.body.data.devOtp, name: 'Test User', consent: true })
    .expect(200);
  assert.equal(ok.body.data.user.phone, '+919876500001');
  assert.equal(ok.body.data.isNewUser, true);

  const cookie = ok.headers['set-cookie'];
  assert.match(cookie[0], /HttpOnly/);
  const refreshed = await api.post('/api/v1/auth/refresh').set('Cookie', cookie).expect(200);
  assert.ok(refreshed.body.data.accessToken);
  await api.post('/api/v1/auth/refresh').set('Cookie', cookie).expect(401);

  await api.post('/api/v1/auth/otp/send').send({ phone }).expect(200);
  const limited = await api.post('/api/v1/auth/otp/send').send({ phone }).expect(429);
  assert.equal(limited.body.error.code, 'OTP_RATE_LIMIT');

  await api.get('/api/v1/users/me').expect(401);
  const me = await api.get('/api/v1/users/me').set(as(ok.body.data.accessToken)).expect(200);
  assert.equal(me.body.data.name, 'Test User');
});

test('vendor applies, admin approves, listing goes live', async () => {
  const { User } = ctx.models;
  const admin = await login('9000000101', 'Admin');
  await User.updateOne({ _id: admin.user.id }, { $addToSet: { roles: 'admin' } });
  state.admin = admin;

  const vendorUser = await login('9000000102', 'Ramesh');
  state.vendor = vendorUser;

  await api.get('/api/v1/admin/vendors').set(as(vendorUser.token)).expect(403);

  const applied = await api
    .post('/api/v1/vendors/apply')
    .set(as(vendorUser.token))
    .send({
      businessName: 'Test Decor House',
      vendorType: ['decor'],
      address: 'Raja Park, Jaipur',
      location: { lng: 75.827, lat: 26.896 },
      pan: 'ABCDE1234F',
      kycDocs: [{ kind: 'pan', fileKey: 'kyc/pan.pdf' }],
      payout: { upiId: 'test@upi' },
    })
    .expect(201);
  assert.equal(applied.body.data.status, 'pending');
  assert.equal(applied.body.data.panMasked, 'XXXXXX234F');

  await api.get('/api/v1/vendor/listings').set(as(vendorUser.token)).expect(403);

  await api
    .patch(`/api/v1/admin/vendors/${applied.body.data.id}/status`)
    .set(as(admin.token))
    .send({ status: 'approved' })
    .expect(200);

  const category = await api
    .post('/api/v1/admin/categories')
    .set(as(admin.token))
    .send({ name: 'Backdrops', slug: 'backdrops', icon: '🌸' })
    .expect(201);
  state.categoryId = category.body.data.id;

  const bad = await api
    .post('/api/v1/vendor/listings')
    .set(as(vendorUser.token))
    .send({ type: 'rental', categoryId: state.categoryId, title: 'No price' })
    .expect(400);
  assert.equal(bad.body.error.code, 'VALIDATION_ERROR');

  const created = await api
    .post('/api/v1/vendor/listings')
    .set(as(vendorUser.token))
    .send({
      type: 'rental',
      categoryId: state.categoryId,
      title: 'Floral Backdrop',
      quantity: 1,
      pricePerDay: 250000,
      depositPerUnit: 150000,
      images: [{ url: 'https://example.com/a.jpg' }],
      delivery: { available: true, baseFee: 35000 },
      setup: { available: true, fee: 50000 },
    })
    .expect(201);
  assert.equal(created.body.data.status, 'pending_review');
  state.listingId = created.body.data.id;

  const hidden = await api.get('/api/v1/listings').expect(200);
  assert.equal(hidden.body.data.length, 0);

  await api
    .patch(`/api/v1/admin/listings/${state.listingId}/status`)
    .set(as(admin.token))
    .send({ status: 'active' })
    .expect(200);

  const near = await api.get('/api/v1/listings?lat=26.8549&lng=75.8243&radiusKm=15').expect(200);
  assert.equal(near.body.data.length, 1);
  assert.equal(near.body.data[0].category, 'Backdrops');
  assert.ok(near.body.data[0].distanceKm > 0);
  assert.equal(near.body.meta.total, 1);

  const far = await api.get('/api/v1/listings?lat=28.6139&lng=77.209&radiusKm=15').expect(200);
  assert.equal(far.body.data.length, 0);

  const text = await api.get('/api/v1/listings?q=floral').expect(200);
  assert.equal(text.body.data.length, 1);

  const cats = await api.get('/api/v1/categories').expect(200);
  assert.equal(cats.body.data[0].listingCount, 1);
});

test('cart pricing, checkout, accept and double-booking protection', async () => {
  const customer = await login('9000000103', 'Priya');
  const other = await login('9000000104', 'Rohit');
  state.customer = customer;

  const address = { label: 'Home', line1: '12 Malviya Nagar', pincode: '302017', location: { lng: 75.8243, lat: 26.8549 } };
  const profile = await api.patch('/api/v1/users/me').set(as(customer.token)).send({ addresses: [address] }).expect(200);
  const otherProfile = await api.patch('/api/v1/users/me').set(as(other.token)).send({ addresses: [address] }).expect(200);

  const cartBody = (addressId) => ({
    items: [{ listingId: state.listingId, qty: 1 }],
    startDate: day(20),
    endDate: day(22),
    fulfilment: { delivery: true, setup: true },
    protection: true,
    eventAddressId: addressId,
  });

  const cart = await api.put('/api/v1/cart').set(as(customer.token)).send(cartBody(profile.body.data.addresses[0].id)).expect(200);
  const amounts = cart.body.data.vendors[0].amounts;
  assert.equal(amounts.rent, 750000);
  assert.equal(amounts.deposit, 150000);
  assert.equal(amounts.deliveryFee, 38500);
  assert.equal(amounts.setupFee, 55000);
  assert.equal(amounts.protectionFee, 37500);
  assert.equal(amounts.convenienceFee, 15000);
  assert.equal(amounts.gst, Math.round((37500 + 15000 + 3500 + 5000) * 0.18));
  assert.equal(cart.body.data.totals.total, amounts.total);
  assert.equal(amounts.commission, undefined);

  const first = await api.post('/api/v1/bookings/checkout').set(as(customer.token)).send({}).expect(201);
  assert.match(first.body.data.bookings[0].bookingNo, /^UR-\d{4}-\d{6}$/);
  state.bookingId = first.body.data.bookings[0].id;

  await api.put('/api/v1/cart').set(as(other.token)).send(cartBody(otherProfile.body.data.addresses[0].id)).expect(200);
  const second = await api.post('/api/v1/bookings/checkout').set(as(other.token)).send({}).expect(201);
  const secondId = second.body.data.bookings[0].id;

  const empty = await api.post('/api/v1/bookings/checkout').set(as(customer.token)).send({}).expect(400);
  assert.equal(empty.body.error.code, 'CART_EMPTY');

  const requests = await api.get('/api/v1/vendor/bookings?status=pending_vendor').set(as(state.vendor.token)).expect(200);
  assert.equal(requests.body.data.length, 2);
  assert.equal(requests.body.data[0].customer.phone, null);
  assert.equal(requests.body.data[0].eventAddress.line1, undefined);

  const accepted = await api.post(`/api/v1/vendor/bookings/${state.bookingId}/accept`).set(as(state.vendor.token)).expect(200);
  assert.equal(accepted.body.data.status, 'confirmed');
  assert.equal(accepted.body.data.customer.phone, '+919000000103');

  const clash = await api.post(`/api/v1/vendor/bookings/${secondId}/accept`).set(as(state.vendor.token)).expect(409);
  assert.equal(clash.body.error.code, 'BOOKING_UNAVAILABLE');

  const avail = await api.get(`/api/v1/listings/${state.listingId}/availability?startDate=${day(20)}&endDate=${day(23)}`).expect(200);
  assert.deepEqual(avail.body.data.days.map((d) => d.free), [0, 0, 0, 0, 1]);

  const rejected = await api
    .post(`/api/v1/vendor/bookings/${secondId}/reject`)
    .set(as(state.vendor.token))
    .send({ reason: 'Already booked' })
    .expect(200);
  assert.equal(rejected.body.data.status, 'cancelled');
  assert.equal(rejected.body.data.cancellation.refundAmount, second.body.data.total);

  const stranger = await login('9000000105', 'Stranger');
  await api.get(`/api/v1/bookings/${state.bookingId}`).set(as(stranger.token)).expect(404);
});

test('delivery, return with damage, dispute resolved by admin', async () => {
  const v = as(state.vendor.token);
  const photos = ['https://example.com/1.jpg', 'https://example.com/2.jpg', 'https://example.com/3.jpg'];

  await api.post(`/api/v1/vendor/bookings/${state.bookingId}/deliver`).set(v).send({ photos: photos.slice(0, 2) }).expect(400);
  await api.post(`/api/v1/vendor/bookings/${state.bookingId}/deliver`).set(v).send({ photos }).expect(200);
  const inUse = await api.post(`/api/v1/bookings/${state.bookingId}/confirm-delivery`).set(as(state.customer.token)).expect(200);
  assert.equal(inUse.body.data.status, 'in_use');

  const returned = await api
    .post(`/api/v1/vendor/bookings/${state.bookingId}/return`)
    .set(v)
    .send({ photos, condition: 'damaged', claimAmount: 80000, note: 'Frame cracked' })
    .expect(200);
  assert.equal(returned.body.data.status, 'disputed');

  const disputes = await api.get('/api/v1/admin/disputes').set(as(state.admin.token)).expect(200);
  assert.equal(disputes.body.data.length, 1);
  const dispute = disputes.body.data[0];
  assert.equal(dispute.claimAmount, 80000);
  assert.ok(dispute.bookingId.bookingNo);

  await api
    .post(`/api/v1/disputes/${dispute.id}/responses`)
    .set(as(state.customer.token))
    .send({ message: 'It was already cracked' })
    .expect(200);

  const deposit = dispute.bookingId.amounts.deposit;
  await api
    .patch(`/api/v1/admin/disputes/${dispute.id}/resolve`)
    .set(as(state.admin.token))
    .send({ customerShare: deposit, vendorShare: 1 })
    .expect(400);

  const resolved = await api
    .patch(`/api/v1/admin/disputes/${dispute.id}/resolve`)
    .set(as(state.admin.token))
    .send({ customerShare: deposit / 2, vendorShare: deposit / 2, note: 'Split 50/50' })
    .expect(200);
  assert.equal(resolved.body.data.booking.status, 'completed');
  assert.equal(resolved.body.data.booking.depositRefund.amount, deposit / 2);

  const earnings = await api.get('/api/v1/vendor/earnings').set(v).expect(200);
  assert.equal(earnings.body.data.paid.bookings, 1);

  const summary = await api.get('/api/v1/admin/reports/summary').set(as(state.admin.token)).expect(200);
  assert.equal(summary.body.data.openDisputes, 0);
  assert.equal(summary.body.data.bookingsByStatus.completed, 1);
});

test('quick add without quantity, cart by days, monthly earnings', async () => {
  const quick = await api
    .post('/api/v1/vendor/listings')
    .set(as(state.vendor.token))
    .send({ type: 'rental', categoryId: state.categoryId, title: 'LED Truss Stand', pricePerDay: 120000 })
    .expect(201);
  assert.equal(quick.body.data.quantity, 1);
  assert.equal(quick.body.data.status, 'pending_review');

  const noStart = await api
    .put('/api/v1/cart')
    .set(as(state.customer.token))
    .send({ items: [{ listingId: state.listingId, qty: 1 }], startDate: null, days: 2 })
    .expect(400);
  assert.equal(noStart.body.error.code, 'DATES_REQUIRED');

  const cart = await api
    .put('/api/v1/cart')
    .set(as(state.customer.token))
    .send({ items: [{ listingId: state.listingId, qty: 1 }], startDate: day(40), days: 2 })
    .expect(200);
  assert.equal(cart.body.data.days, 2);
  assert.equal(cart.body.data.endDate.slice(0, 10), day(41));
  assert.equal(cart.body.data.vendors[0].amounts.rent, 500000);

  const month = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 7);
  const earnings = await api.get(`/api/v1/vendor/earnings?month=${month}`).set(as(state.vendor.token)).expect(200);
  assert.equal(earnings.body.data.month.key, month);
  assert.equal(earnings.body.data.month.bookings, 1);
  await api.get('/api/v1/vendor/earnings?month=2026-13').set(as(state.vendor.token)).expect(400);
});

test('email and password login for the frontend auth page', async () => {
  const register = (body) => api.post('/api/auth/register').send({ businessName: '', adminCode: '', ...body });
  const login = (body) => api.post('/api/auth/login').send(body);

  const customer = await register({ name: 'Neha', email: 'Neha@Example.com', password: 'secret123', role: 'customer' }).expect(201);
  assert.equal(customer.body.user.role, 'customer');
  assert.equal(customer.body.user.email, 'neha@example.com');
  assert.ok(customer.body.token);
  assert.equal(JSON.stringify(customer.body).includes('passwordHash'), false);

  const dup = await register({ name: 'Neha', email: 'neha@example.com', password: 'secret123' }).expect(409);
  assert.equal(dup.body.message, dup.body.error.message);

  await register({ name: 'Short', email: 'short@example.com', password: '123' }).expect(400);
  const wrong = await login({ email: 'neha@example.com', password: 'wrongpass', role: 'customer' }).expect(401);
  assert.equal(wrong.body.message, 'Incorrect email or password');

  const ok = await login({ email: 'neha@example.com', password: 'secret123', role: 'customer' }).expect(200);
  const me = await api.get('/api/v1/users/me').set(as(ok.body.token)).expect(200);
  assert.equal(me.body.data.name, 'Neha');
  assert.equal(me.body.data.passwordHash, undefined);
  await login({ email: 'neha@example.com', password: 'secret123', role: 'vendor' }).expect(403);

  await register({ name: 'Vik', email: 'vik@example.com', password: 'secret123', role: 'vendor' }).expect(400);
  const vendor = await register({
    name: 'Vik',
    email: 'vik@example.com',
    password: 'secret123',
    role: 'vendor',
    businessName: 'Vik Tents',
  }).expect(201);
  assert.equal(vendor.body.user.role, 'vendor');
  assert.equal(vendor.body.user.vendorStatus, 'pending');
  await api.get('/api/v1/vendor/listings').set(as(vendor.body.token)).expect(403);

  const pending = await api.get('/api/v1/admin/vendors?status=pending').set(as(state.admin.token)).expect(200);
  const vikVendor = pending.body.data.find((v) => v.businessName === 'Vik Tents');
  const incomplete = await api
    .patch(`/api/v1/admin/vendors/${vikVendor.id}/status`)
    .set(as(state.admin.token))
    .send({ status: 'approved' })
    .expect(409);
  assert.equal(incomplete.body.error.code, 'VENDOR_INCOMPLETE');

  await api
    .post('/api/v1/vendors/apply')
    .set(as(vendor.body.token))
    .send({ businessName: 'Vik Tents', vendorType: ['tent'], address: 'Sodala, Jaipur', location: { lng: 75.77, lat: 26.9 } })
    .expect(200);
  await api.patch(`/api/v1/admin/vendors/${vikVendor.id}/status`).set(as(state.admin.token)).send({ status: 'approved' }).expect(200);
  const vendorLogin = await login({ email: 'vik@example.com', password: 'secret123', role: 'vendor' }).expect(200);
  assert.equal(vendorLogin.body.user.vendorStatus, 'approved');
  await api.get('/api/v1/vendor/listings').set(as(vendorLogin.body.token)).expect(200);

  const noCode = await register({ name: 'Boss', email: 'boss@example.com', password: 'secret123', role: 'admin' }).expect(403);
  assert.equal(noCode.body.error.code, 'ADMIN_CODE_INVALID');
  const admin = await register({
    name: 'Boss',
    email: 'boss@example.com',
    password: 'secret123',
    role: 'admin',
    adminCode: 'test-admin-code',
  }).expect(201);
  await api.get('/api/v1/admin/reports/summary').set(as(admin.body.token)).expect(200);

  await api.post('/api/v1/auth/login').send({ email: 'boss@example.com', password: 'secret123', role: 'admin' }).expect(200);
});
