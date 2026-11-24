import { env, isTest } from '../config/env.js';
import { GeoCache } from '../models/index.js';
import { AppError } from '../utils/AppError.js';

let lastCall = 0;

async function nominatim(query) {
  const wait = lastCall + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
  const url = `${env.NOMINATIM_URL}/search?format=jsonv2&limit=5&countrycodes=in&addressdetails=0&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { 'User-Agent': env.GEOCODE_USER_AGENT, 'Accept-Language': 'en' } });
  if (!res.ok) throw new AppError(502, 'GEOCODE_FAILED', 'Address lookup is unavailable right now');
  const rows = await res.json();
  return rows.map((r) => ({ label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) }));
}

let provider = nominatim;

export function setGeocoder(fn) {
  provider = fn ?? nominatim;
}

export async function geocode(rawQuery) {
  const query = rawQuery.trim().toLowerCase().replace(/\s+/g, ' ');
  const cached = await GeoCache.findOne({ query });
  if (cached) return { results: cached.results, cached: true };
  if (isTest && provider === nominatim) return { results: [], cached: false };
  const results = await provider(query.includes('jaipur') ? query : `${query}, jaipur`);
  await GeoCache.updateOne({ query }, { results, createdAt: new Date() }, { upsert: true });
  return { results, cached: false };
}
