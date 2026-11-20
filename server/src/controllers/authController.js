import { z } from 'zod';
import { env, isProd } from '../config/env.js';
import { settings } from '../config/settings.js';
import { User, Vendor } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { ok } from '../utils/respond.js';
import { phoneSchema } from '../utils/validators.js';
import { safeEqual } from '../utils/crypto.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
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

const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email'));
const loginRole = z.enum(['customer', 'vendor', 'admin']).default('customer');

const registerSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter your name').max(80),
    email: emailSchema,
    password: z.string().min(8, 'Password must be at least 8 characters').max(100),
    role: loginRole,
    businessName: z.string().trim().max(120).optional(),
    adminCode: z.string().optional(),
  })
  .refine((v) => v.role !== 'vendor' || (v.businessName?.length ?? 0) >= 2, {
    message: 'Enter your business name',
    path: ['businessName'],
  });

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password'),
  role: loginRole,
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

async function sendAuthResponse(res, user, role, status = 200) {
  const vendor = role === 'vendor' ? await Vendor.findOne({ userId: user._id }).select('status businessName') : null;
  const accessToken = await startSession(res, user);
  const publicUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role,
    roles: user.roles,
  };
  if (vendor) {
    publicUser.vendorStatus = vendor.status;
    publicUser.businessName = vendor.businessName;
  }
  res.status(status).json({ success: true, token: accessToken, user: publicUser, data: { accessToken, user: publicUser } });
}

export async function register(req, res) {
  const { name, email, password, role, businessName, adminCode } = registerSchema.parse(req.body);

  if (role === 'admin') {
    const allowed = env.ADMIN_SIGNUP_CODE && adminCode && safeEqual(adminCode, env.ADMIN_SIGNUP_CODE);
    if (!allowed) throw new ApiError(403, 'ADMIN_CODE_INVALID', 'Invalid admin code');
  }
  if (await User.exists({ email })) {
    throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists. Please log in');
  }

  const user = await User.create({
    name,
    email,
    passwordHash: await hashPassword(password),
    roles: role === 'admin' ? ['customer', 'admin'] : ['customer'],
    consentAt: new Date(),
  });
  if (role === 'vendor') await Vendor.create({ userId: user._id, businessName, status: 'pending' });

  await sendAuthResponse(res, user, role, 201);
}

export async function login(req, res) {
  const { email, password, role } = loginSchema.parse(req.body);
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password');
  }
  assertActive(user);

  if (role === 'admin' && !user.roles.includes('admin')) {
    throw new ApiError(403, 'ROLE_MISMATCH', 'This account does not have admin access');
  }
  if (role === 'vendor' && !(await Vendor.exists({ userId: user._id }))) {
    throw new ApiError(403, 'ROLE_MISMATCH', 'This account is not registered as a vendor');
  }

  await sendAuthResponse(res, user, role);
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
