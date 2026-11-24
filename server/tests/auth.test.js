import { cookiesFrom, login, register, startTestServer } from './helpers.js';

let ctx;
let api;

beforeAll(async () => {
  ctx = await startTestServer();
  api = ctx.api;
});

afterAll(async () => {
  await ctx.stop();
});

describe('health and error format', () => {
  test('health reports the database', async () => {
    const res = await api.get('/health').expect(200);
    expect(res.body.data.db).toBe('connected');
    await api.get('/api/v1/health').expect(200);
  });

  test('unknown route returns the standard error shape', async () => {
    const res = await api.get('/api/v1/nope').expect(404);
    expect(res.body).toEqual({
      success: false,
      message: expect.any(String),
      error: { code: 'NOT_FOUND', message: expect.any(String) },
    });
  });

  test('security headers are set by helmet', async () => {
    const res = await api.get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('register', () => {
  test('creates a customer, sets httpOnly cookies and never returns a token or hash', async () => {
    const { res } = await register(api, { name: 'Neha', email: 'Neha@Example.com' });
    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ name: 'Neha', email: 'neha@example.com', role: 'customer' });

    const raw = res.headers['set-cookie'].join(' ');
    expect(raw).toMatch(/accessToken=.*HttpOnly/);
    expect(raw).toMatch(/refreshToken=.*HttpOnly/);
    expect(JSON.stringify(res.body)).not.toMatch(/token|passwordHash/i);
  });

  test('stores a bcrypt hash', async () => {
    const user = await ctx.models.User.findOne({ email: 'neha@example.com' }).select('+passwordHash');
    expect(user.passwordHash).toMatch(/^\$2[aby]\$04\$/);
  });

  test('rejects duplicates, short passwords and bad emails', async () => {
    const dup = await register(api, { name: 'Neha', email: 'neha@example.com' });
    expect(dup.res.status).toBe(409);
    expect(dup.res.body.error.code).toBe('EMAIL_TAKEN');

    const short = await register(api, { name: 'Short', email: 'short@example.com', password: '123' });
    expect(short.res.status).toBe(400);

    const bad = await register(api, { name: 'Bad', email: 'not-an-email' });
    expect(bad.res.status).toBe(400);
    expect(bad.res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('vendor sign-up needs a business name and starts pending', async () => {
    const missing = await register(api, { name: 'Vik', email: 'vik@example.com', role: 'vendor' });
    expect(missing.res.status).toBe(400);

    const ok = await register(api, {
      name: 'Vik',
      email: 'vik@example.com',
      role: 'vendor',
      businessName: 'Vik Tents',
    });
    expect(ok.res.status).toBe(201);
    expect(ok.user).toMatchObject({ role: 'vendor', vendorStatus: 'pending', businessName: 'Vik Tents' });

    const blocked = await api.get('/api/v1/vendor/listings').set('Cookie', ok.cookies);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('VENDOR_NOT_APPROVED');
  });

  test('admin sign-up needs the admin code', async () => {
    const noCode = await register(api, { name: 'Boss', email: 'boss@example.com', role: 'admin' });
    expect(noCode.res.status).toBe(403);
    expect(noCode.res.body.error.code).toBe('ADMIN_CODE_INVALID');

    const ok = await register(api, {
      name: 'Boss',
      email: 'boss@example.com',
      role: 'admin',
      adminCode: 'test-admin-code',
    });
    expect(ok.res.status).toBe(201);
    await api.get('/api/v1/admin/reports/summary').set('Cookie', ok.cookies).expect(200);
  });
});

describe('login, refresh and logout', () => {
  test('login sets cookies that unlock protected routes', async () => {
    const { res, cookies } = await login(api, { email: 'neha@example.com', password: 'secret123', role: 'customer' });
    expect(res.status).toBe(200);
    const me = await api.get('/api/v1/users/me').set('Cookie', cookies).expect(200);
    expect(me.body.data.name).toBe('Neha');
    expect(me.body.data.passwordHash).toBeUndefined();
    const auth = await api.get('/api/v1/auth/me').set('Cookie', cookies).expect(200);
    expect(auth.body.data.user.role).toBe('customer');
  });

  test('wrong password is 401 and wrong role is 403', async () => {
    const wrong = await login(api, { email: 'neha@example.com', password: 'nope-nope', role: 'customer' });
    expect(wrong.res.status).toBe(401);
    expect(wrong.res.body.message).toBe('Incorrect email or password');

    const role = await login(api, { email: 'neha@example.com', password: 'secret123', role: 'admin' });
    expect(role.res.status).toBe(403);
    expect(role.res.body.error.code).toBe('ROLE_MISMATCH');
  });

  test('protected routes need the cookie', async () => {
    await api.get('/api/v1/users/me').expect(401);
    await api.get('/api/v1/users/me').set('Authorization', 'Bearer something').expect(401);
    await api.get('/api/v1/users/me').set('Cookie', 'accessToken=garbage').expect(401);
  });

  test('customer cannot reach admin or vendor areas', async () => {
    const { cookies } = await login(api, { email: 'neha@example.com', password: 'secret123', role: 'customer' });
    await api.get('/api/v1/admin/vendors').set('Cookie', cookies).expect(403);
    await api.get('/api/v1/vendor/listings').set('Cookie', cookies).expect(403);
  });

  test('refresh rotates the token and the old one stops working', async () => {
    const { cookies } = await login(api, { email: 'neha@example.com', password: 'secret123', role: 'customer' });
    const refreshCookie = cookies.filter((c) => c.startsWith('refreshToken='));

    const first = await api.post('/api/v1/auth/refresh').set('Cookie', refreshCookie).expect(200);
    expect(cookiesFrom(first).some((c) => c.startsWith('accessToken='))).toBe(true);
    await api.post('/api/v1/auth/refresh').set('Cookie', refreshCookie).expect(401);
  });

  test('logout revokes the refresh token and clears cookies', async () => {
    const { cookies } = await login(api, { email: 'neha@example.com', password: 'secret123', role: 'customer' });
    const out = await api.post('/api/v1/auth/logout').set('Cookie', cookies).expect(200);
    expect(out.headers['set-cookie'].join(' ')).toMatch(/accessToken=;/);
    await api
      .post('/api/v1/auth/refresh')
      .set(
        'Cookie',
        cookies.filter((c) => c.startsWith('refreshToken=')),
      )
      .expect(401);
  });

  test('the /api/auth alias used by the frontend works', async () => {
    const res = await api
      .post('/api/auth/login')
      .set('X-Forwarded-For', '10.9.9.9')
      .send({ email: 'neha@example.com', password: 'secret123', role: 'customer' })
      .expect(200);
    expect(res.body.user.role).toBe('customer');
  });
});

describe('login rate limit', () => {
  test('five failed attempts per IP, then 429 with Retry-After', async () => {
    const attempt = (password) =>
      api
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', '203.0.113.7')
        .send({ email: 'neha@example.com', password, role: 'customer' });

    await attempt('secret123').expect(200);
    for (let i = 0; i < 5; i += 1) await attempt('wrong-pass').expect(401);

    const blocked = await attempt('wrong-pass').expect(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_LOGIN_ATTEMPTS');
    expect(blocked.body.message).toBe('Too many login attempts, try again in 15 minutes');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);

    await api
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '203.0.113.8')
      .send({ email: 'neha@example.com', password: 'secret123', role: 'customer' })
      .expect(200);
  });
});

describe('input safety', () => {
  test('mongo operators in the body are stripped, so injection fails validation', async () => {
    const res = await api
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.8.8.8')
      .send({ email: { $gt: '' }, password: { $gt: '' } });
    expect(res.status).toBe(400);
  });

  test('mongo operators in the query string are stripped', async () => {
    const res = await api.get('/api/v1/listings?q[$ne]=x');
    expect(res.status).toBe(400);
  });

  test('bad JSON gets a clean 400', async () => {
    const res = await api
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .set('X-Forwarded-For', '10.7.7.7')
      .send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});
