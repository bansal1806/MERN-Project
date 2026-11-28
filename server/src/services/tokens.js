import jwt from 'jsonwebtoken';
import { env, isProd } from '../config/env.js';
import { RefreshToken } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { sha256, randomId } from '../utils/crypto.js';
import { DAY, MINUTE } from '../utils/dates.js';

export const ACCESS_COOKIE = 'accessToken';
export const REFRESH_COOKIE = 'refreshToken';

function baseCookie() {
  return { httpOnly: true, secure: isProd, sameSite: isProd ? 'none' : 'lax' };
}

export function accessCookieOptions() {
  return { ...baseCookie(), path: '/', maxAge: env.ACCESS_TOKEN_TTL_MIN * MINUTE };
}

export function refreshCookieOptions() {
  return { ...baseCookie(), path: '/api', maxAge: env.REFRESH_TOKEN_DAYS * DAY };
}

export function signAccessToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, env.JWT_ACCESS_SECRET, {
    expiresIn: `${env.ACCESS_TOKEN_TTL_MIN}m`,
  });
}

export const SOCKET_TICKET_SECONDS = 60;

export function signSocketTicket(user) {
  return jwt.sign({ sub: user.id }, env.JWT_ACCESS_SECRET, { expiresIn: SOCKET_TICKET_SECONDS, audience: 'socket' });
}

export function verifySocketTicket(ticket) {
  try {
    return jwt.verify(ticket, env.JWT_ACCESS_SECRET, { audience: 'socket' });
  } catch {
    throw new AppError(401, 'TOKEN_INVALID', 'Socket ticket expired');
  }
}

export function verifyAccessToken(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
  } catch {
    throw new AppError(401, 'TOKEN_INVALID', 'Session expired, please refresh');
  }
  if (payload.aud) throw new AppError(401, 'TOKEN_INVALID', 'Session expired, please refresh');
  return payload;
}

async function issueRefreshToken(userId) {
  const token = jwt.sign({ sub: String(userId), jti: randomId() }, env.JWT_REFRESH_SECRET, {
    expiresIn: `${env.REFRESH_TOKEN_DAYS}d`,
  });
  await RefreshToken.create({
    userId,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_DAYS * DAY),
  });
  return token;
}

export async function startSession(res, user) {
  const refreshToken = await issueRefreshToken(user._id);
  res.cookie(ACCESS_COOKIE, signAccessToken(user), accessCookieOptions());
  res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
}

export function clearSession(res) {
  const { maxAge, ...access } = accessCookieOptions();
  const { maxAge: refreshMaxAge, ...refresh } = refreshCookieOptions();
  res.clearCookie(ACCESS_COOKIE, access);
  res.clearCookie(REFRESH_COOKIE, refresh);
}

export async function rotateRefreshToken(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_REFRESH_SECRET);
  } catch {
    throw new AppError(401, 'REFRESH_INVALID', 'Please log in again');
  }
  const doc = await RefreshToken.findOneAndDelete({ tokenHash: sha256(token) });
  if (!doc) throw new AppError(401, 'REFRESH_INVALID', 'Please log in again');
  return payload.sub;
}

export async function revokeRefreshToken(token) {
  await RefreshToken.deleteOne({ tokenHash: sha256(token) });
}

export async function revokeAllForUser(userId) {
  await RefreshToken.deleteMany({ userId });
}
