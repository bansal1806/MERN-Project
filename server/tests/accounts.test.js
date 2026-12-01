import { cookiesFrom, createAccount, login, nextIp, register, startTestServer } from './helpers.js';

const PASSWORD = 'secret123';
const NEW_PASSWORD = 'my-own-password-1';

let ctx;
let api;
let admin;
let counter = 0;

beforeAll(async () => {
  ctx = await startTestServer();
  api = ctx.api;
  admin = (await createAccount(ctx, { name: 'Boss', email: 'boss@acc.in', role: 'admin' })).cookies;
});

afterAll(async () => {
  await ctx.stop();
});

function details(overrides = {}) {
  counter += 1;
  return {
    name: 'Kavya Joshi',
    businessName: `Kavya Lights ${counter}`,
    email: `kavya${counter}@acc.in`,
    phone: `98111${String(counter).padStart(5, '0')}`,
    vendorType: ['sound_light', 'sound_light'],
    address: 'Malviya Nagar, Jaipur',
    description: 'Fairy lights and speakers',
    consent: true,
    ...overrides,
  };
}

const send = (body) => api.post('/api/v1/vendors/applications').set('X-Forwarded-For', nextIp()).send(body);
const asAdmin = (method, path) => api[method](`/api/v1/admin/vendor-applications${path}`).set('Cookie', admin);

async function applied(overrides) {
  const body = details(overrides);
  await send(body).expect(201);
  const application = await ctx.models.VendorApplication.findOne({ email: body.email }).sort({ createdAt: -1 });
  return { body, application };
}

describe('one login for everyone', () => {
  test('email and password alone decide which account opens', async () => {
    await register(api, { name: 'Customer', email: 'customer@acc.in' });
    await createAccount(ctx, { name: 'Vendor', email: 'vendor@acc.in', role: 'vendor', businessName: 'Acc Decor' });

    for (const [email, role] of [
      ['customer@acc.in', 'customer'],
      ['vendor@acc.in', 'vendor'],
      ['boss@acc.in', 'admin'],
    ]) {
      const { res, user } = await login(api, { email, password: PASSWORD });
      expect(res.status).toBe(200);
      expect(user.role).toBe(role);
      expect(user.mustChangePassword).toBe(false);
    }
  });

  test('a role sent with the login is ignored', async () => {
    const { res, user } = await login(api, { email: 'customer@acc.in', password: PASSWORD, role: 'admin' });
    expect(res.status).toBe(200);
    expect(user.role).toBe('customer');
  });

  test.each(['vendor', 'admin'])('nobody can register as a %s', async (role) => {
    const { res } = await register(api, {
      name: 'Sneaky',
      email: `sneaky-${role}@acc.in`,
      role,
      businessName: 'Sneaky Co',
      adminCode: 'test-admin-code',
    });
    expect(res.status).toBe(400);
    expect(await ctx.models.User.exists({ email: `sneaky-${role}@acc.in` })).toBeNull();
  });

  test('customers cannot turn themselves into vendors', async () => {
    const { cookies } = await login(api, { email: 'customer@acc.in', password: PASSWORD });
    await api
      .post('/api/v1/vendors/apply')
      .set('Cookie', cookies)
      .send({
        businessName: 'Sneaky Co',
        vendorType: ['tent'],
        address: 'Sodala, Jaipur',
        location: { lng: 75.77, lat: 26.9 },
      })
      .expect(403);
  });
});

describe('vendor applications', () => {
  test('anyone can apply, admins are told, and no account is created', async () => {
    const { body, application } = await applied();
    expect(application).toMatchObject({ status: 'new', phone: `+91${body.phone}` });
    expect([...application.vendorType]).toEqual(['sound_light']);
    expect(application.consentAt).toBeInstanceOf(Date);
    expect(await ctx.models.User.exists({ email: body.email })).toBeNull();

    const notice = await ctx.models.Notification.findOne({ title: 'New vendor application' }).sort({ createdAt: -1 });
    expect(notice).toMatchObject({ link: '/admin/applications' });
    expect(notice.body).toContain(body.businessName);
  });

  test('incomplete applications are refused and admin-only fields are ignored', async () => {
    const missing = [{ consent: false }, { vendorType: [] }, { phone: '12345' }, { email: 'nope' }, { address: 'x' }];
    for (const bad of missing) await send(details(bad)).expect(400);

    const { application } = await applied({ status: 'account_created', adminNote: 'trust me' });
    expect(application.status).toBe('new');
    expect(application.adminNote).toBeUndefined();
  });

  test('a second application gets the same reply but cannot change the first', async () => {
    const { body } = await applied();
    const first = await send(details()).expect(201);
    const repeat = await send({ ...body, phone: '9000012345', businessName: 'Changed' }).expect(201);
    expect(repeat.body).toEqual(first.body);

    const saved = await ctx.models.VendorApplication.find({ email: body.email });
    expect(saved).toHaveLength(1);
    expect(saved[0].businessName).toBe(body.businessName);
  });

  test('only admins can see or handle applications', async () => {
    const { application } = await applied();
    const { cookies } = await login(api, { email: 'customer@acc.in', password: PASSWORD });
    const base = '/api/v1/admin/vendor-applications';
    const calls = [
      ['get', base],
      ['patch', `${base}/${application.id}`],
      ['post', `${base}/${application.id}/account`],
      ['post', `${base}/${application.id}/password`],
    ];
    for (const [method, path] of calls) {
      await api[method](path).expect(401);
      await api[method](path).set('Cookie', cookies).expect(403);
    }
  });

  test('admins can mark one as contacted, then reject it, and the person can apply again', async () => {
    const { body, application } = await applied();
    await asAdmin('patch', `/${application.id}`).send({ status: 'contacted', note: 'Called' }).expect(200);
    const contacted = await asAdmin('get', '?status=contacted').expect(200);
    expect(contacted.body.data.find((a) => a.id === application.id)).toMatchObject({ adminNote: 'Called' });

    await asAdmin('patch', `/${application.id}`).send({ status: 'account_created' }).expect(400);
    await asAdmin('patch', `/${application.id}`).send({ status: 'rejected' }).expect(200);
    await asAdmin('patch', `/${application.id}`).send({ status: 'contacted' }).expect(409);
    await asAdmin('post', `/${application.id}/account`).expect(409);

    await send(body).expect(201);
    expect(await ctx.models.VendorApplication.countDocuments({ email: body.email })).toBe(2);
  });
});

describe('vendor accounts made by an admin', () => {
  test('the password is shown once and never saved as text', async () => {
    const { body, application } = await applied();
    const res = await asAdmin('post', `/${application.id}/account`).expect(201);
    const { credentials } = res.body.data;
    expect(res.headers['cache-control']).toBe('no-store');
    expect(credentials.email).toBe(body.email);
    expect(credentials.password).toMatch(/^[A-Za-z2-9]{14}$/);

    const user = await ctx.models.User.findOne({ email: body.email }).select('+passwordHash');
    expect(user).toMatchObject({ role: 'vendor', mustChangePassword: true });
    expect(user.consentAt).toEqual(application.consentAt);
    const vendor = await ctx.models.Vendor.findOne({ userId: user._id });
    expect(vendor).toMatchObject({ status: 'pending', businessName: body.businessName, address: body.address });

    const { VendorApplication, AuditLog, Notification } = ctx.models;
    const saved = [
      user,
      user.passwordHash,
      ...(await VendorApplication.find()),
      ...(await AuditLog.find()),
      ...(await Notification.find()),
    ];
    expect(JSON.stringify(saved)).not.toContain(credentials.password);
    expect(await AuditLog.exists({ action: 'application.account_created', targetId: application.id })).not.toBeNull();

    await asAdmin('post', `/${application.id}/account`).expect(409);
    expect(await ctx.models.User.countDocuments({ email: body.email })).toBe(1);
  });

  test('two admins clicking together create only one account', async () => {
    const { body, application } = await applied();
    const results = await Promise.all([1, 2].map(() => asAdmin('post', `/${application.id}/account`)));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);

    const { password } = results.find((r) => r.status === 201).body.data.credentials;
    expect((await login(api, { email: body.email, password })).res.status).toBe(200);
    expect(await ctx.models.Vendor.countDocuments({ businessName: body.businessName })).toBe(1);
  });

  test('an application can never change an existing account', async () => {
    const { application } = await applied({ email: 'customer@acc.in' });
    const res = await asAdmin('post', `/${application.id}/account`).expect(409);
    expect(res.body.error.code).toBe('ACCOUNT_EXISTS');
    const { user } = await login(api, { email: 'customer@acc.in', password: PASSWORD });
    expect(user.role).toBe('customer');

    await register(api, { name: 'Phone', email: 'phone@acc.in', phone: '9222200001' });
    const samePhone = await applied({ phone: '9222200001' });
    await asAdmin('post', `/${samePhone.application.id}/account`).expect(409);
    expect(await ctx.models.User.exists({ email: samePhone.body.email })).toBeNull();
    expect((await ctx.models.VendorApplication.findById(samePhone.application.id)).status).toBe('new');
  });

  test('the vendor must choose a new password before using anything else', async () => {
    const { body, application } = await applied();
    const created = await asAdmin('post', `/${application.id}/account`).expect(201);
    const { password } = created.body.data.credentials;
    const first = await login(api, { email: body.email, password });
    expect(first.user).toMatchObject({ role: 'vendor', vendorStatus: 'pending', mustChangePassword: true });

    await api.get('/api/v1/auth/me').set('Cookie', first.cookies).expect(200);
    for (const path of ['/vendors/me', '/users/me', '/notifications', '/auth/socket-ticket', '/vendor/listings']) {
      const blocked = await api.get(`/api/v1${path}`).set('Cookie', first.cookies).expect(403);
      expect(blocked.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
    }
    await api.patch('/api/v1/users/me').set('Cookie', first.cookies).send({ name: 'X' }).expect(403);
    await api.delete('/api/v1/users/me').set('Cookie', first.cookies).expect(403);

    const refreshed = await api.post('/api/v1/auth/refresh').set('Cookie', first.cookies).expect(200);
    const cookies = cookiesFrom(refreshed);
    await api.get('/api/v1/vendors/me').set('Cookie', cookies).expect(403);

    const change = (newPassword) =>
      api
        .patch('/api/v1/users/me/password')
        .set('X-Forwarded-For', nextIp())
        .set('Cookie', cookies)
        .send({ currentPassword: password, newPassword });
    await change(password).expect(400);
    const changed = await change(NEW_PASSWORD).expect(200);

    const me = await api.get('/api/v1/vendors/me').set('Cookie', cookiesFrom(changed)).expect(200);
    expect(me.body.data.businessName).toBe(body.businessName);
    const unapproved = await api.get('/api/v1/vendor/listings').set('Cookie', cookiesFrom(changed)).expect(403);
    expect(unapproved.body.error.code).toBe('VENDOR_NOT_APPROVED');
    expect((await login(api, { email: body.email, password })).res.status).toBe(401);
    const again = await login(api, { email: body.email, password: NEW_PASSWORD });
    expect(again.user.mustChangePassword).toBe(false);

    await asAdmin('post', `/${application.id}/password`).expect(409);
  });

  test('a lost temporary password can be replaced until the vendor chooses their own', async () => {
    const { body, application } = await applied();
    await asAdmin('post', `/${application.id}/password`).expect(409);
    const created = await asAdmin('post', `/${application.id}/account`).expect(201);
    const old = created.body.data.credentials.password;
    const session = await login(api, { email: body.email, password: old });

    const list = await asAdmin('get', '?status=account_created').expect(200);
    expect(list.body.data.find((a) => a.id === application.id).canReplacePassword).toBe(true);

    const replaced = await asAdmin('post', `/${application.id}/password`).expect(200);
    const fresh = replaced.body.data.credentials.password;
    expect(replaced.headers['cache-control']).toBe('no-store');
    expect(fresh).not.toBe(old);
    await api.post('/api/v1/auth/refresh').set('Cookie', session.cookies).expect(401);
    expect((await login(api, { email: body.email, password: old })).res.status).toBe(401);
    expect((await login(api, { email: body.email, password: fresh })).res.status).toBe(200);

    await ctx.models.User.updateOne({ email: body.email }, { isBlocked: true });
    await asAdmin('post', `/${application.id}/password`).expect(409);
    const blocked = await asAdmin('get', '?status=account_created').expect(200);
    expect(blocked.body.data.find((a) => a.id === application.id).canReplacePassword).toBe(false);
  });

  test('deleting the account also deletes its application', async () => {
    const { body, application } = await applied();
    const created = await asAdmin('post', `/${application.id}/account`).expect(201);
    const { cookies } = await login(api, { email: body.email, password: created.body.data.credentials.password });
    const changed = await api
      .patch('/api/v1/users/me/password')
      .set('X-Forwarded-For', nextIp())
      .set('Cookie', cookies)
      .send({ currentPassword: created.body.data.credentials.password, newPassword: NEW_PASSWORD })
      .expect(200);
    await api.delete('/api/v1/users/me').set('Cookie', cookiesFrom(changed)).expect(200);
    expect(await ctx.models.VendorApplication.findById(application.id)).toBeNull();
  });
});

describe('admin accounts', () => {
  test('are created on the server and must also choose a new password', async () => {
    const { createAdminAccount } = await import('../src/services/accounts.js');
    const { email, password } = await createAdminAccount({ name: 'New Admin', email: 'new-admin@acc.in' });
    await expect(createAdminAccount({ name: 'Again', email })).rejects.toThrow('already exists');

    const { user, cookies } = await login(api, { email, password });
    expect(user).toMatchObject({ role: 'admin', mustChangePassword: true });
    await api.get('/api/v1/admin/reports/summary').set('Cookie', cookies).expect(403);
  });
});
