import { clientOrigins } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const EXEMPT_PATHS = new Set(['/api/v1/payments/webhook']);

function originOf(req) {
  const origin = req.get('origin');
  if (origin) return origin;
  const referer = req.get('referer');
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return 'invalid';
  }
}

export function isAllowedOrigin(origin) {
  return clientOrigins.includes(String(origin).replace(/\/$/, ''));
}

export function originGuard(req, res, next) {
  if (SAFE_METHODS.has(req.method) || EXEMPT_PATHS.has(req.path)) return next();
  const origin = originOf(req);
  if (origin === null) return next();
  if (!isAllowedOrigin(origin)) {
    return next(new AppError(403, 'CSRF_ORIGIN', 'This request did not come from the Utsav Rent app'));
  }
  next();
}
