import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = process.env.E2E_API_PORT ?? '5055';
const clientUrl = process.env.E2E_CLIENT_URL ?? 'http://localhost:5173';

const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });

const env = {
  ...process.env,
  NODE_ENV: 'development',
  PORT: port,
  MONGODB_URI: mongo.getUri('utsav_e2e'),
  CLIENT_URL: clientUrl,
  JWT_ACCESS_SECRET: crypto.randomBytes(32).toString('hex'),
  JWT_REFRESH_SECRET: crypto.randomBytes(32).toString('hex'),
  BCRYPT_ROUNDS: '4',
  TRUST_PROXY_HOPS: '0',
  API_RATE_LIMIT: process.env.E2E_API_RATE_LIMIT ?? '5000',
  RAZORPAY_KEY_ID: '',
  RAZORPAY_KEY_SECRET: '',
  RAZORPAY_WEBHOOK_SECRET: '',
  CLOUDINARY_CLOUD_NAME: '',
  CLOUDINARY_API_KEY: '',
  CLOUDINARY_API_SECRET: '',
  REDIS_URL: '',
  SMTP_HOST: '',
  JOBS_CRON: '0 0 1 1 *',
};

function run(args, options = {}) {
  return spawn(process.execPath, args, { cwd: serverDir, env, stdio: 'inherit', ...options });
}

const seedCode = await new Promise((resolve) => run(['scripts/seed.js']).on('exit', resolve));
if (seedCode !== 0) {
  await mongo.stop();
  process.exit(seedCode ?? 1);
}

const api = run(['src/server.js']);

async function shutdown(code = 0) {
  api.kill();
  await mongo.stop();
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
api.on('exit', (code) => shutdown(code ?? 0));
