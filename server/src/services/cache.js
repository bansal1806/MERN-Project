import Redis from 'ioredis';
import { env, isTest } from '../config/env.js';

const memory = new Map();
let redis = null;

if (env.REDIS_URL && !isTest) {
  redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1, lazyConnect: true, enableOfflineQueue: false });
  redis.on('error', (err) => console.error(`[cache] redis error: ${err.message}`));
  redis.connect().catch(() => {});
}

export const cacheMode = () => (redis?.status === 'ready' ? 'redis' : 'memory');

async function get(key) {
  if (redis?.status === 'ready') {
    const raw = await redis.get(key);
    return raw ? JSON.parse(raw) : null;
  }
  const hit = memory.get(key);
  if (!hit || hit.expires < Date.now()) {
    memory.delete(key);
    return null;
  }
  return hit.value;
}

async function set(key, value, ttlSeconds) {
  if (redis?.status === 'ready') {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    return;
  }
  if (memory.size > 500) memory.clear();
  memory.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
}

let localVersion = 1;
async function catalogVersion() {
  if (redis?.status === 'ready') return (await redis.get('catalog:version')) ?? '1';
  return String(localVersion);
}

export async function bumpCatalog() {
  localVersion += 1;
  memory.clear();
  if (redis?.status === 'ready') await redis.incr('catalog:version');
}

export function cacheResponse(prefix, ttlSeconds = 60) {
  return async (req, res, next) => {
    try {
      const key = `${prefix}:v${await catalogVersion()}:${req.originalUrl}`;
      const hit = await get(key);
      if (hit) {
        res.set('X-Cache', 'HIT');
        return res.status(200).json(hit);
      }
      res.set('X-Cache', 'MISS');
      const json = res.json.bind(res);
      res.json = (body) => {
        if (res.statusCode === 200 && body?.success) set(key, body, ttlSeconds).catch(() => {});
        return json(body);
      };
      next();
    } catch {
      next();
    }
  };
}

export function invalidateCatalog(req, res, next) {
  res.on('finish', () => {
    if (res.statusCode < 400) bumpCatalog().catch(() => {});
  });
  next();
}
