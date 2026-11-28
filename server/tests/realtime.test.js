import http from 'node:http';
import { io as connect } from 'socket.io-client';
import { bookAndPay, makeMarket, startTestServer } from './helpers.js';

let ctx;
let api;
let m;
let server;
let url;
let sockets;
const clients = [];

function open(cookies) {
  return new Promise((resolve, reject) => {
    const client = connect(url, {
      extraHeaders: { Cookie: cookies.join('; ') },
      transports: ['websocket'],
      forceNew: true,
    });
    clients.push(client);
    client.on('connect', () => resolve(client));
    client.on('connect_error', reject);
  });
}

function next(client, event, match = () => true, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), timeoutMs);
    const handler = (payload) => {
      if (!match(payload)) return;
      clearTimeout(timer);
      client.off(event, handler);
      resolve(payload);
    };
    client.on(event, handler);
  });
}

const emit = (client, event, payload) => new Promise((resolve) => client.emit(event, payload, resolve));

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

describe('socket authentication', () => {
  test('connections without a valid cookie are refused', async () => {
    await expect(open(['accessToken=nope'])).rejects.toThrow(/UNAUTHENTICATED/);
  });
});

describe('live booking updates', () => {
  test('the vendor hears about a paid request and the customer sees the acceptance live', async () => {
    const customer = await open(m.customer);
    const vendor = await open(m.vendor);

    const vendorHearsRequest = next(vendor, 'booking:status', (p) => p.status === 'pending_vendor');
    const vendorNotified = next(vendor, 'notification:new', (n) => n.title === 'New booking request');
    const { bookingId } = await bookAndPay(ctx, m);
    expect((await vendorHearsRequest).bookingId).toBe(bookingId);
    await vendorNotified;

    const customerSeesConfirm = next(
      customer,
      'booking:status',
      (p) => p.bookingId === bookingId && p.status === 'confirmed',
    );
    await api.post(`/api/v1/vendor/bookings/${bookingId}/accept`).set('Cookie', m.vendor).expect(200);
    expect((await customerSeesConfirm).status).toBe('confirmed');
    m.bookingId = bookingId;
    m.sockets = { customer, vendor };
  });

  test('notifications are stored and can be marked read', async () => {
    const list = await api.get('/api/v1/notifications').set('Cookie', m.customer).expect(200);
    expect(list.body.meta.unreadCount).toBeGreaterThan(0);
    const first = list.body.data[0];
    await api.patch(`/api/v1/notifications/${first.id}/read`).set('Cookie', m.customer).expect(200);
    await api.patch(`/api/v1/notifications/${first.id}/read`).set('Cookie', m.vendor).expect(404);
    const all = await api.post('/api/v1/notifications/read-all').set('Cookie', m.customer).expect(200);
    expect(all.body.data.updated).toBeGreaterThanOrEqual(0);
    const unread = await api.get('/api/v1/notifications?unread=true').set('Cookie', m.customer).expect(200);
    expect(unread.body.data).toHaveLength(0);
  });

  test('confirmation emails are sent', async () => {
    const { sentMail } = await import('../src/services/mailer.js');
    expect(sentMail.some((mail) => /Booking confirmed/.test(mail.subject))).toBe(true);
  });
});

describe('chat', () => {
  test('messages arrive live in the thread room', async () => {
    const { customer, vendor } = m.sockets;
    expect(await emit(customer, 'thread:join', m.bookingId)).toEqual({ ok: true });
    expect(await emit(vendor, 'thread:join', m.bookingId)).toEqual({ ok: true });

    const arrives = next(customer, 'message:new', (msg) => msg.body.startsWith('Reaching'));
    const sent = await emit(vendor, 'message:send', {
      threadId: m.bookingId,
      body: 'Reaching at 5 pm, call me on 9876543210',
    });
    expect(sent.ok).toBe(true);
    const message = await arrives;
    expect(message.masked).toBe(false);
    expect(message.body).toContain('9876543210');
  });

  test('phone numbers and emails are masked before the booking is confirmed', async () => {
    const { bookingId } = await bookAndPay(ctx, m);
    const res = await api
      .post(`/api/v1/threads/${bookingId}/messages`)
      .set('Cookie', m.customer)
      .send({ body: 'Call me at +91 98765 43210 or mail priya@example.com' })
      .expect(201);
    expect(res.body.data.masked).toBe(true);
    expect(res.body.data.body).not.toMatch(/98765|example\.com/);

    const history = await api.get(`/api/v1/threads/${bookingId}/messages`).set('Cookie', m.vendor).expect(200);
    expect(history.body.data).toHaveLength(1);

    const vendorInbox = await api.get('/api/v1/notifications').set('Cookie', m.vendor).expect(200);
    const toVendor = vendorInbox.body.data.find((n) => n.type === 'message' && n.data?.threadId === bookingId);
    expect(toVendor.link).toBe(`/vendor/bookings/${bookingId}`);
    await api
      .post(`/api/v1/threads/${bookingId}/messages`)
      .set('Cookie', m.vendor)
      .send({ body: 'Reply from the vendor' })
      .expect(201);
    const customerInbox = await api.get('/api/v1/notifications').set('Cookie', m.customer).expect(200);
    const toCustomer = customerInbox.body.data.find((n) => n.type === 'message' && n.data?.threadId === bookingId);
    expect(toCustomer.link).toBe(`/bookings/${bookingId}`);
  });

  test('outsiders cannot read or join a thread', async () => {
    const { register } = await import('./helpers.js');
    const stranger = await register(api, { name: 'Stranger', email: 'stranger@rt.in' });
    await api.get(`/api/v1/threads/${m.bookingId}/messages`).set('Cookie', stranger.cookies).expect(404);
    const socket = await open(stranger.cookies);
    const joined = await emit(socket, 'thread:join', m.bookingId);
    expect(joined.ok).toBe(false);
    const sent = await emit(socket, 'message:send', { threadId: m.bookingId, body: 'hi' });
    expect(sent.ok).toBe(false);
  });

  test('empty messages are rejected', async () => {
    await api
      .post(`/api/v1/threads/${m.bookingId}/messages`)
      .set('Cookie', m.customer)
      .send({ body: '   ' })
      .expect(400);
  });
});
