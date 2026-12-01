import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';

export function setTestEnv(extra = {}) {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:1/unused',
    JWT_ACCESS_SECRET: 'test-access-secret-that-is-long-enough-123',
    JWT_REFRESH_SECRET: 'test-refresh-secret-that-is-long-enough-456',
    BCRYPT_ROUNDS: '4',
    ...extra,
  });
}

export async function startTestServer() {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  setTestEnv({ MONGODB_URI: mongo.getUri('utsav-test') });

  const mongoose = (await import('mongoose')).default;
  const { connectDB } = await import('../src/config/db.js');
  const { default: app } = await import('../src/app.js');
  const models = await import('../src/models/index.js');

  const log = console.log;
  console.log = () => {};
  await connectDB();
  console.log = log;

  return {
    app,
    api: request(app),
    models,
    async stop() {
      await mongoose.disconnect();
      await mongo.stop();
    },
  };
}

let ipCounter = 0;
export function nextIp() {
  ipCounter += 1;
  return `10.0.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`;
}

export function cookiesFrom(res) {
  return (res.headers['set-cookie'] || []).map((c) => c.split(';')[0]);
}

export async function register(api, body) {
  const res = await api
    .post('/api/v1/auth/register')
    .set('X-Forwarded-For', nextIp())
    .send({ password: 'secret123', role: 'customer', consent: true, ...body });
  return { res, cookies: cookiesFrom(res), user: res.body.data?.user };
}

export async function login(api, body) {
  const res = await api.post('/api/v1/auth/login').set('X-Forwarded-For', nextIp()).send(body);
  return { res, cookies: cookiesFrom(res), user: res.body.data?.user };
}

export async function createAccount(ctx, { name, email, phone, role, businessName, password = 'secret123' }) {
  const { hashPassword } = await import('../src/utils/password.js');
  const { User, Vendor } = ctx.models;
  const passwordHash = await hashPassword(password);
  const account = await User.create({
    name,
    email,
    role,
    passwordHash,
    ...(phone ? { phone: `+91${phone}` } : {}),
  });
  if (role === 'vendor') await Vendor.create({ userId: account._id, businessName, status: 'pending' });
  return login(ctx.api, { email, password });
}

export async function pay(api, cookies, orderId, expected = 200) {
  const { signPayment, FAKE_KEY_SECRET } = await import('../src/services/gateway.js');
  const paymentId = `pay_test_${Math.random().toString(36).slice(2, 10)}`;
  return api
    .post('/api/v1/payments/verify')
    .set('Cookie', cookies)
    .send({
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signPayment(orderId, paymentId, FAKE_KEY_SECRET),
    })
    .expect(expected);
}

export const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

let marketCounter = 0;
export async function makeMarket(ctx, { listing: listingOverrides = {} } = {}) {
  marketCounter += 1;
  const tag = `m${marketCounter}${Date.now().toString(36)}`;
  const { api, models } = ctx;
  const { Category, Listing, Vendor } = models;

  const admin = await createAccount(ctx, {
    name: 'Admin',
    email: `admin-${tag}@t.in`,
    role: 'admin',
  });
  const vendor = await createAccount(ctx, {
    name: 'Ramesh',
    email: `vendor-${tag}@t.in`,
    role: 'vendor',
    businessName: `Decor ${tag}`,
    phone: `98765${String(marketCounter).padStart(5, '0')}`,
  });
  const vendorDoc = await Vendor.findOneAndUpdate(
    { businessName: `Decor ${tag}` },
    {
      status: 'approved',
      vendorType: ['decor', 'tent'],
      address: 'Raja Park, Jaipur',
      location: { type: 'Point', coordinates: [75.827, 26.896] },
      serviceRadiusKm: 25,
    },
    { returnDocument: 'after' },
  );
  const category = await Category.create({ name: `Cat ${tag}`, slug: `cat-${tag}` });
  const listing = await Listing.create({
    vendorId: vendorDoc._id,
    type: 'rental',
    categoryId: category._id,
    title: `Backdrop ${tag}`,
    quantity: 10,
    pricePerDay: 100000,
    depositPerUnit: 50000,
    damageChart: { minor: 10000, major: 30000, totalLoss: 50000 },
    location: { type: 'Point', coordinates: [75.82, 26.85] },
    status: 'active',
    approvedAt: new Date(),
    ...listingOverrides,
  });
  const customer = await register(api, { name: 'Priya Sharma', email: `customer-${tag}@t.in` });
  const profile = await api
    .patch('/api/v1/users/me')
    .set('Cookie', customer.cookies)
    .send({ addresses: [{ line1: '12 Malviya Nagar', pincode: '302017', location: { lng: 75.8243, lat: 26.8549 } }] });
  return {
    tag,
    admin: admin.cookies,
    vendor: vendor.cookies,
    vendorUser: vendor.user,
    vendorDoc,
    category,
    listing,
    customer: customer.cookies,
    customerUser: customer.user,
    addressId: profile.body.data.addresses[0].id,
  };
}

let offsetCounter = 5;
export async function bookAndPay(ctx, m, { qty = 1, days = 1, cookies = m.customer, extra = {} } = {}) {
  offsetCounter += days + 2;
  const start = day(offsetCounter);
  await ctx.api
    .put('/api/v1/cart')
    .set('Cookie', cookies)
    .send({ items: [{ listingId: m.listing.id, qty }], startDate: start, days, eventAddressId: m.addressId, ...extra })
    .expect(200);
  const res = await ctx.api.post('/api/v1/bookings/checkout').set('Cookie', cookies).send({}).expect(201);
  if (res.body.data.razorpayOrder) await pay(ctx.api, cookies, res.body.data.razorpayOrder.id);
  return { bookingId: res.body.data.bookings[0].id, checkout: res.body.data };
}

export async function runRentalToReturn(ctx, m, bookingId) {
  const photos = ['https://e.com/1.jpg', 'https://e.com/2.jpg', 'https://e.com/3.jpg'];
  await ctx.api.post(`/api/v1/vendor/bookings/${bookingId}/accept`).set('Cookie', m.vendor).expect(200);
  await ctx.api
    .post(`/api/v1/vendor/bookings/${bookingId}/deliver`)
    .set('Cookie', m.vendor)
    .send({ photos })
    .expect(200);
  await ctx.api.post(`/api/v1/bookings/${bookingId}/confirm-delivery`).set('Cookie', m.customer).expect(200);
  return photos;
}

export async function quiet(fn) {
  const log = console.log;
  console.log = () => {};
  try {
    return await fn();
  } finally {
    console.log = log;
  }
}
