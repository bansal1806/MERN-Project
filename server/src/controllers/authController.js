import { z } from 'zod';
import { isProd } from '../config/env.js';
import { settings } from '../config/settings.js';
import { User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { ok } from '../utils/respond.js';
import { phoneSchema } from '../utils/validators.js';
import { sendOtp as sendOtpCode, verifyOtp as checkOtp } from '../services/otp.js';
import {
  REFRESH_COOKIE,
  refreshCookieOptions,
  signAccessToken,
  issueRefreshToken,
  rotateRefreshToken,
  revokeRefreshToken,
} from '../services/tokens.js';

const sendSchema = z.object({ phone: phoneSchema });

const verifySchema = z.object({
  phone: phoneSchema,
  otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  name: z.string().trim().min(1).max(80).optional(),
  consent: z.boolean().optional(),
});

async function startSession(res, user) {
  const refreshToken = await issueRefreshToken(user._id);
  res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
  return signAccessToken(user);
}

function assertActive(user) {
  if (user.isBlocked || user.status === 'deleted') {
    throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account is disabled');
  }
}

export async function sendOtp(req, res) {
  const { phone } = sendSchema.parse(req.body);
  const code = await sendOtpCode(phone);
  const data = { phone, expiresInSeconds: settings.otpTtlMinutes * 60 };
  if (!isProd) data.devOtp = code;
  ok(res, data);
}

export async function verifyOtp(req, res) {
  const { phone, otp, name, consent } = verifySchema.parse(req.body);
  await checkOtp(phone, otp);

  let user = await User.findOne({ phone });
  const isNewUser = !user;
  if (isNewUser) {
    if (!consent) throw new ApiError(400, 'CONSENT_REQUIRED', 'Please accept the terms and privacy policy to sign up');
    user = await User.create({ phone, name, consentAt: new Date() });
  }
  assertActive(user);

  const accessToken = await startSession(res, user);
  ok(res, { accessToken, user, isNewUser });
}

export async function refresh(req, res) {
  const token = req.cookies[REFRESH_COOKIE];
  if (!token) throw new ApiError(401, 'REFRESH_INVALID', 'Please log in again');

  const userId = await rotateRefreshToken(token);
  const user = await User.findById(userId);
  if (!user) throw new ApiError(401, 'REFRESH_INVALID', 'Please log in again');
  assertActive(user);

  const accessToken = await startSession(res, user);
  ok(res, { accessToken, user });
}

export async function logout(req, res) {
  const token = req.cookies[REFRESH_COOKIE];
  if (token) await revokeRefreshToken(token);
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
  ok(res, null);
}
