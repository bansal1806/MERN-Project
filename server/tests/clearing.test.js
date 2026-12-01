import { createAccount, makeMarket, register, startTestServer } from './helpers.js';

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

describe('clearing saved details', () => {
  test('several customers can remove their phone numbers, and a removed number can be used again', async () => {
    const people = [];
    for (const n of [1, 2]) {
      people.push(await register(api, { name: 'Sam', email: `sam${n}@clear.in`, phone: `900001111${n}` }));
    }
    for (const { cookies } of people) {
      const res = await call('patch', '/users/me', cookies, { phone: null, avatarUrl: null }).expect(200);
      expect(res.body.data.phone).toBeUndefined();
    }
    const raw = await ctx.models.User.findById(people[0].user.id).lean();
    expect(Object.keys(raw)).not.toEqual(expect.arrayContaining(['phone']));
    await call('patch', '/users/me', people[1].cookies, { phone: '9000011111' }).expect(200);
  });

  test('photos are removed only when asked, and names cannot be empty', async () => {
    const photo = 'https://e.com/me.jpg';
    await call('patch', '/users/me', m.customer, { avatarUrl: photo }).expect(200);
    const kept = await call('patch', '/users/me', m.customer, { name: 'Priya' }).expect(200);
    expect(kept.body.data.avatarUrl).toBe(photo);
    const removed = await call('patch', '/users/me', m.customer, { avatarUrl: null }).expect(200);
    expect(removed.body.data.avatarUrl).toBeUndefined();
    await call('patch', '/users/me', m.customer, { name: null }).expect(400);
    await call('patch', '/users/me', m.customer, { avatarUrl: 'not a link' }).expect(400);
  });

  test('vendors can change their phone number but must keep one', async () => {
    const refused = await call('patch', '/users/me', m.vendor, { phone: null }).expect(400);
    expect(refused.body.error.code).toBe('PHONE_REQUIRED');
    await call('patch', '/users/me', m.vendor, { phone: '9000022222' }).expect(200);

    const without = await createAccount(ctx, {
      name: 'No phone',
      email: 'nophone@clear.in',
      role: 'vendor',
      businessName: 'No Phone Co',
    });
    await call('patch', '/users/me', without.cookies, { name: 'Still works', phone: null }).expect(200);
  });

  test('vendors can remove their logo and one payout method, but not both', async () => {
    const save = (body, status = 200) => call('patch', '/vendors/me', m.vendor, body).expect(status);
    await ctx.models.Vendor.updateOne({ _id: m.vendorDoc._id }, { 'payout.razorpayAccountId': 'acc_keep' });
    await save({ logoUrl: 'https://e.com/logo.png', payout: { upiId: 'shop@okhdfc', bankLast4: '1234' } });

    const { data } = (await save({ logoUrl: null, payout: { upiId: null } })).body;
    expect(data.logoUrl).toBeUndefined();
    expect(data.payout).toEqual({ razorpayAccountId: 'acc_keep', bankLast4: '1234' });

    const refused = await save({ description: 'Not saved', payout: { bankLast4: null } }, 400);
    expect(refused.body.error.code).toBe('PAYOUT_REQUIRED');
    const saved = await ctx.models.Vendor.findById(m.vendorDoc._id);
    expect(saved.payout.bankLast4).toBe('1234');
    expect(saved.description).not.toBe('Not saved');

    const swapped = await save({ payout: { upiId: 'new@okaxis', bankLast4: null } });
    expect(swapped.body.data.payout).toEqual({ razorpayAccountId: 'acc_keep', upiId: 'new@okaxis' });
  });

  test('organisation billing details can be removed, but its name and type cannot', async () => {
    await call('post', '/organisations', m.customer, {
      name: 'Audit College',
      type: 'college',
      gstin: '08ABCDE1234F1Z5',
      billingAddress: 'Old road',
      billingEmail: 'bills@clear.in',
    }).expect(201);
    const res = await call('patch', '/organisations/me', m.customer, {
      gstin: null,
      billingAddress: null,
      billingEmail: null,
    }).expect(200);
    for (const key of ['gstin', 'billingAddress', 'billingEmail']) expect(res.body.data[key]).toBeUndefined();
    expect(res.body.data).toMatchObject({ name: 'Audit College', type: 'college' });
    await call('patch', '/organisations/me', m.customer, { name: null }).expect(400);
    await call('patch', '/organisations/me', m.customer, { type: null }).expect(400);
  });

  test('a vendor who reapplies without a GSTIN no longer needs a GST document', async () => {
    const vendor = await createAccount(ctx, {
      name: 'Gita',
      email: 'gita@clear.in',
      role: 'vendor',
      businessName: 'Gita Tents',
    });
    const apply = (extra) =>
      call('post', '/vendors/apply', vendor.cookies, {
        businessName: 'Gita Tents',
        vendorType: ['tent'],
        address: 'Sodala, Jaipur',
        location: { lng: 75.77, lat: 26.9 },
        kycDocs: ['aadhaar', 'pan', 'shop_photo'].map((kind) => ({ kind, fileKey: `kyc/${kind}` })),
        payout: { upiId: 'gita@okhdfc' },
        ...extra,
      }).expect(200);
    const missing = async (id) =>
      (await call('get', `/admin/vendors/${id}/kyc`, m.admin).expect(200)).body.data.missingForApproval.join();

    const { id } = (await apply({ gstin: '08ABCDE1234F1Z5', pan: 'ABCDE1234F' })).body.data;
    expect(await missing(id)).toContain('gst document');
    const status = (value) => call('patch', `/admin/vendors/${id}/status`, m.admin, { status: value });
    await status('rejected').expect(200);

    const again = await apply({});
    expect(again.body.data.gstin).toBeUndefined();
    expect(again.body.data.panMasked).toBe('XXXXXX234F');
    expect(await missing(id)).not.toContain('gst');
    for (const kind of ['aadhaar', 'pan', 'shop_photo']) {
      await call('patch', `/admin/vendors/${id}/kyc/${kind}`, m.admin, { verified: true }).expect(200);
    }
    await status('approved').expect(200);
  });
});

describe('notifications', () => {
  test('one can be marked as read, but not by someone else', async () => {
    const { Notification } = ctx.models;
    const [first] = await Notification.create(
      ['First', 'Second'].map((title) => ({ userId: m.customerUser.id, type: 'test', title })),
    );
    const unread = async () => (await call('get', '/notifications', m.customer).expect(200)).body.meta.unreadCount;
    const before = await unread();

    await call('patch', `/notifications/${first.id}/read`, m.vendor).expect(404);
    expect(await unread()).toBe(before);
    await call('patch', `/notifications/${first.id}/read`, m.customer).expect(200);
    await call('patch', `/notifications/${first.id}/read`, m.customer).expect(200);
    expect(await unread()).toBe(before - 1);
  });
});
