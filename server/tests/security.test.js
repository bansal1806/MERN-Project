import http from 'node:http';
import { io as connect } from 'socket.io-client';
import { createAccount, bookAndPay, day, login, makeMarket, register, startTestServer } from './helpers.js';

let ctx;
let api;
let m;
let server;
let url;
let sockets;
const clients = [];
const APP_ORIGIN = 'http://localhost:5173';

function open({ cookies, ticket, origin } = {}) {
  return new Promise((resolve, reject) => {
    const extraHeaders = {};
    if (cookies) extraHeaders.Cookie = cookies.join('; ');
    if (origin) extraHeaders.Origin = origin;
    const client = connect(url, {
      extraHeaders,
      auth: ticket ? { ticket } : undefined,
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    clients.push(client);
    client.on('connect', () => resolve(client));
    client.on('connect_error', (err) => reject(err));
  });
}

beforeAll(async () => {
  ctx = await startTestServer();
  api = ctx.api;
  sockets = await import('../src/sockets/index.js');
  server = http.createServer(ctx.app);
  sockets.initSockets(server);
  await new Promise((resolve) => server.listen(0, resolve));
  url = `http://127.0.0.1:${server.address().port}`;
  m = await makeMarket(ctx);
});

afterAll(async () => {
  for (const c of clients) c.close();
  await sockets.closeSockets();
  await new Promise((resolve) => server.close(resolve));
  await ctx.stop();
});

describe('CSRF protection', () => {
  test('state-changing requests from another website are refused', async () => {
    const res = await api
      .post('/api/v1/notifications/read-all')
      .set('Cookie', m.customer)
      .set('Origin', 'https://evil.example')
      .expect(403);
    expect(res.body.error.code).toBe('CSRF_ORIGIN');

    await api
      .post('/api/v1/notifications/read-all')
      .set('Cookie', m.customer)
      .set('Referer', 'https://evil.example/page')
      .expect(403);
    await api.post('/api/v1/notifications/read-all').set('Cookie', m.customer).set('Origin', 'null').expect(403);
  });

  test('requests from the app, safe methods and non-browser clients still work', async () => {
    await api.post('/api/v1/notifications/read-all').set('Cookie', m.customer).set('Origin', APP_ORIGIN).expect(200);
    await api.post('/api/v1/notifications/read-all').set('Cookie', m.customer).expect(200);
    await api.get('/api/v1/users/me').set('Cookie', m.customer).set('Origin', 'https://evil.example').expect(200);
  });

  test('the Razorpay webhook is exempt because it is signed', async () => {
    const res = await api
      .post('/api/v1/payments/webhook')
      .set('Origin', 'https://api.razorpay.com')
      .set('Content-Type', 'application/json')
      .send('{}');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SIGNATURE');
  });
});

describe('socket security', () => {
  test('connections from another website are refused even with valid cookies', async () => {
    await expect(open({ cookies: m.customer, origin: 'https://evil.example' })).rejects.toThrow();
    const ok = await open({ cookies: m.customer, origin: APP_ORIGIN });
    expect(ok.connected).toBe(true);
  });

  test('a short-lived ticket lets the app connect without cookies, but is not a login token', async () => {
    const res = await api.get('/api/v1/auth/socket-ticket').set('Cookie', m.customer).expect(200);
    expect(res.body.data.expiresInSeconds).toBe(60);
    const client = await open({ ticket: res.body.data.ticket, origin: APP_ORIGIN });
    expect(client.connected).toBe(true);

    await api.get('/api/v1/users/me').set('Cookie', `accessToken=${res.body.data.ticket}`).expect(401);
    await expect(open({ ticket: 'not-a-ticket' })).rejects.toThrow(/UNAUTHENTICATED/);
    await api.get('/api/v1/auth/socket-ticket').expect(401);
  });
});

describe('consent and passwords', () => {
  test('sign-up needs explicit consent', async () => {
    const res = await api
      .post('/api/v1/auth/register')
      .send({ name: 'No Consent', email: 'noconsent@t.in', password: 'secret123', role: 'customer' })
      .expect(400);
    expect(res.body.error.message).toMatch(/accept the terms/);
    await api
      .post('/api/v1/auth/register')
      .send({ name: 'Said No', email: 'saidno@t.in', password: 'secret123', consent: false })
      .expect(400);
  });

  test('users can change their password, which signs out other sessions', async () => {
    const user = await register(api, { name: 'Pass Changer', email: 'changer@t.in' });
    const other = await login(api, { email: 'changer@t.in', password: 'secret123', role: 'customer' });

    await api
      .patch('/api/v1/users/me/password')
      .set('Cookie', user.cookies)
      .send({ currentPassword: 'wrong-pass', newPassword: 'newsecret123' })
      .expect(401);
    await api
      .patch('/api/v1/users/me/password')
      .set('Cookie', user.cookies)
      .send({ currentPassword: 'secret123', newPassword: 'secret123' })
      .expect(400);
    const changed = await api
      .patch('/api/v1/users/me/password')
      .set('Cookie', user.cookies)
      .send({ currentPassword: 'secret123', newPassword: 'newsecret123' })
      .expect(200);
    expect(changed.headers['set-cookie'].join(' ')).toMatch(/accessToken=/);

    const refresh = other.cookies.filter((c) => c.startsWith('refreshToken='));
    await api.post('/api/v1/auth/refresh').set('Cookie', refresh).expect(401);
    expect((await login(api, { email: 'changer@t.in', password: 'secret123', role: 'customer' })).res.status).toBe(401);
    expect((await login(api, { email: 'changer@t.in', password: 'newsecret123', role: 'customer' })).res.status).toBe(
      200,
    );
  });
});

describe('account deletion', () => {
  test('is blocked while a booking is open', async () => {
    await bookAndPay(ctx, m);
    const res = await api.delete('/api/v1/users/me').set('Cookie', m.customer).expect(409);
    expect(res.body.error.code).toBe('ACTIVE_BOOKINGS');
  });

  test('removes personal details and frees the email', async () => {
    const user = await register(api, { name: 'Leaving Soon', email: 'leaving@t.in', phone: '9811122233' });
    await api
      .patch('/api/v1/users/me')
      .set('Cookie', user.cookies)
      .send({ addresses: [{ line1: '1 Some Street', pincode: '302001' }] })
      .expect(200);
    await api.delete('/api/v1/users/me').set('Cookie', user.cookies).expect(200);

    const stored = await ctx.models.User.findById(user.user.id);
    expect(stored).toMatchObject({ name: 'Deleted user', status: 'deleted' });
    expect(stored.phone).toBeUndefined();
    expect(stored.addresses).toHaveLength(0);
    expect(stored.email).not.toBe('leaving@t.in');

    expect((await login(api, { email: 'leaving@t.in', password: 'secret123', role: 'customer' })).res.status).toBe(401);
    const again = await register(api, { name: 'Back Again', email: 'leaving@t.in' });
    expect(again.res.status).toBe(201);
  });
});

describe('chat flood protection', () => {
  test('more than 20 messages a minute are refused', async () => {
    const { bookingId } = await bookAndPay(ctx, m);
    for (let i = 0; i < 20; i += 1) {
      await api
        .post(`/api/v1/threads/${bookingId}/messages`)
        .set('Cookie', m.vendor)
        .send({ body: `msg ${i}` })
        .expect(201);
    }
    const res = await api
      .post(`/api/v1/threads/${bookingId}/messages`)
      .set('Cookie', m.vendor)
      .send({ body: 'one more' })
      .expect(429);
    expect(res.body.error.code).toBe('CHAT_RATE_LIMITED');
  });
});

describe('vendor calendar', () => {
  test('vendors see their own calendar, including blocks and paused listings', async () => {
    await api
      .post(`/api/v1/vendor/listings/${m.listing.id}/blocks`)
      .set('Cookie', m.vendor)
      .send({ dates: [day(90)], qty: 2, reason: 'Maintenance' })
      .expect(201);
    await api
      .patch(`/api/v1/vendor/listings/${m.listing.id}`)
      .set('Cookie', m.vendor)
      .send({ status: 'paused' })
      .expect(200);

    await api.get(`/api/v1/listings/${m.listing.id}/availability?startDate=${day(90)}&endDate=${day(91)}`).expect(404);
    const res = await api
      .get(`/api/v1/vendor/listings/${m.listing.id}/availability?startDate=${day(90)}&endDate=${day(91)}`)
      .set('Cookie', m.vendor)
      .expect(200);
    expect(res.body.data.status).toBe('paused');
    expect(res.body.data.days[0]).toMatchObject({ blocked: 2, free: 8 });
    expect(res.body.data.blocks[0].reason).toBe('Maintenance');

    const stranger = await createAccount(ctx, {
      name: 'Other',
      email: 'othervendor@t.in',
      role: 'vendor',
      businessName: 'Other Co',
    });
    await api
      .get(`/api/v1/vendor/listings/${m.listing.id}/availability?startDate=${day(90)}&endDate=${day(91)}`)
      .set('Cookie', stranger.cookies)
      .expect(403);
  });
});
