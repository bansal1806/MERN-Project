import crypto from 'node:crypto';

export function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

export function safeEqual(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function randomToken(bytes = 40) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function randomOtp() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}
