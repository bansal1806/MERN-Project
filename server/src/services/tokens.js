import jwt from 'jsonwebtoken';
import { env, isProd } from '../config/env.js';
import { RefreshToken } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { sha256, randomToken } from '../utils/crypto.js';
import { DAY } from '../utils/dates.js';

export const REFRESH_COOKIE = 'refreshToken';

export function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/api/v1/auth',
    maxAge: env.REFRESH_TOKEN_DAYS * DAY,
  };
}

export function signAccessToken(user) {
  return jwt.sign({ sub: user.id, roles: user.roles }, env.JWT_ACCESS_SECRET, { expiresIn: env.ACCESS_TOKEN_TTL });
}

export function verifyAccessToken(token) {
  try {
    return jwt.verify(token, env.JWT_ACCESS_SECRET);
  } catch {
    throw new ApiError(401, 'TOKEN_INVALID', 'Session expired, please refresh');
  }
}

export async function issueRefreshToken(userId) {
  const token = randomToken();
  await RefreshToken.create({
    userId,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_DAYS * DAY),
  });
  return token;
}

export async function rotateRefreshToken(token) {
  const doc = await RefreshToken.findOneAndDelete({ tokenHash: sha256(token) });
  if (!doc || doc.expiresAt < new Date()) throw new ApiError(401, 'REFRESH_INVALID', 'Please log in again');
  return doc.userId;
}

export async function revokeRefreshToken(token) {
  await RefreshToken.deleteOne({ tokenHash: sha256(token) });
}

export async function revokeAllForUser(userId) {
  await RefreshToken.deleteMany({ userId });
}
