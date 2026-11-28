import http from 'k6/http';
import { check, sleep } from 'k6';

const API = __ENV.API_URL || 'http://localhost:5055/api/v1';
const ORIGIN = __ENV.ORIGIN || 'http://localhost:5173';
const PEAK = Number(__ENV.PEAK_USERS || 40);
const PASSWORD = __ENV.DEMO_PASSWORD || 'utsav123';

export const options = {
  scenarios: {
    search: {
      executor: 'ramping-vus',
      exec: 'search',
      startVUs: 0,
      stages: [
        { duration: '30s', target: PEAK },
        { duration: '1m', target: PEAK * 5 },
        { duration: '30s', target: 0 },
      ],
    },
    checkout: {
      executor: 'ramping-vus',
      exec: 'checkout',
      startVUs: 0,
      stages: [
        { duration: '30s', target: Math.ceil(PEAK / 4) },
        { duration: '1m', target: Math.ceil((PEAK * 5) / 4) },
        { duration: '30s', target: 0 },
      ],
    },
  },
  thresholds: {
    'http_req_duration{name:search}': ['p(95)<1500'],
    'http_req_duration{name:cart}': ['p(95)<2000'],
    http_req_failed: ['rate<0.01'],
  },
};

const PLACES = [
  { lat: 26.9124, lng: 75.7873 },
  { lat: 26.8549, lng: 75.8243 },
  { lat: 26.9855, lng: 75.8513 },
];
const TERMS = ['', 'chair', 'light', 'backdrop', 'tent', 'mandap'];

function isoDay(offset) {
  return new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export function setup() {
  const listings = http.get(`${API}/listings?limit=50`).json('data') || [];
  const rentals = listings.filter((l) => l.type === 'rental').map((l) => ({ id: l.id, quantity: l.quantity ?? 1 }));
  if (!rentals.length) throw new Error('No rental listings found. Seed the database first.');

  const login = http.post(`${API}/auth/login`, JSON.stringify({ email: 'aarav@utsavrent.in', password: PASSWORD }), {
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    tags: { name: 'login' },
  });
  if (login.status !== 200) throw new Error(`Demo customer login failed with ${login.status}`);
  const cookie = Object.entries(login.cookies)
    .filter(([name]) => name === 'accessToken')
    .map(([name, values]) => `${name}=${values[0].value}`)
    .join('; ');
  const me = http.get(`${API}/users/me`, { headers: { Cookie: cookie } }).json('data');
  return { rentals, cookie, addressId: me?.addresses?.[0]?.id ?? null };
}

export function search() {
  const place = pick(PLACES);
  const start = 3 + Math.floor(Math.random() * 30);
  const query = [
    `lat=${place.lat}`,
    `lng=${place.lng}`,
    'radiusKm=25',
    `q=${pick(TERMS)}`,
    `sort=${pick(['distance', 'price_asc', 'rating'])}`,
    `startDate=${isoDay(start)}`,
    `endDate=${isoDay(start + 1)}`,
  ].join('&');
  const res = http.get(`${API}/listings?${query}`, { tags: { name: 'search' } });
  check(res, { 'search ok': (r) => r.status === 200 });
  http.get(`${API}/categories`, { tags: { name: 'categories' } });
  sleep(1 + Math.random() * 2);
}

export function checkout(data) {
  const headers = { 'Content-Type': 'application/json', Origin: ORIGIN, Cookie: data.cookie };
  const start = 5 + Math.floor(Math.random() * 40);
  const item = pick(data.rentals);
  const res = http.put(
    `${API}/cart`,
    JSON.stringify({
      items: [{ listingId: item.id, qty: 1 + Math.floor(Math.random() * Math.min(3, item.quantity)) }],
      startDate: isoDay(start),
      days: 1 + Math.floor(Math.random() * 3),
      fulfilment: { delivery: true, setup: false },
      protection: Math.random() > 0.5,
      couponCode: null,
      useCredit: false,
      eventAddressId: data.addressId,
    }),
    { headers, tags: { name: 'cart' } },
  );
  check(res, { 'cart priced': (r) => r.status === 200 && r.json('data.totals.total') > 0 });
  sleep(2 + Math.random() * 3);
}
