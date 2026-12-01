import rateLimit from 'express-rate-limit';
import { env, isTest } from '../config/env.js';
import { settings } from '../config/settings.js';
import { AppError } from '../utils/AppError.js';
import { MINUTE } from '../utils/dates.js';

function limiter({ windowMs, limit, code, message, skipInTests = false, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => skipInTests && isTest,
    handler: (req, res, next) => {
      const resetTime = req.rateLimit?.resetTime?.getTime?.() ?? Date.now() + windowMs;
      res.set('Retry-After', String(Math.max(1, Math.ceil((resetTime - Date.now()) / 1000))));
      next(new AppError(429, code, message));
    },
  });
}

export const apiLimiter = limiter({
  windowMs: MINUTE,
  limit: env.API_RATE_LIMIT,
  code: 'RATE_LIMITED',
  message: 'Too many requests, please slow down',
  skipInTests: true,
});

export const loginLimiter = limiter({
  windowMs: settings.loginWindowMin * MINUTE,
  limit: settings.loginMaxFailures,
  skipSuccessfulRequests: true,
  code: 'TOO_MANY_LOGIN_ATTEMPTS',
  message: `Too many login attempts, try again in ${settings.loginWindowMin} minutes`,
});

export const applicationLimiter = limiter({
  windowMs: 60 * MINUTE,
  limit: 10,
  code: 'RATE_LIMITED',
  message: 'Too many applications from this network, try again later',
  skipInTests: true,
});

export const registerLimiter = limiter({
  windowMs: 60 * MINUTE,
  limit: 20,
  code: 'RATE_LIMITED',
  message: 'Too many sign-ups from this network, try again later',
  skipInTests: true,
});
