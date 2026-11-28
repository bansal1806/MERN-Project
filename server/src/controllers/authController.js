import { env } from '../config/env.js';
import { User, Vendor } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';
import { safeEqual } from '../utils/crypto.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import {
  REFRESH_COOKIE,
  SOCKET_TICKET_SECONDS,
  signSocketTicket,
  startSession,
  clearSession,
  rotateRefreshToken,
  revokeRefreshToken,
} from '../services/tokens.js';

function assertActive(user) {
  if (user.isBlocked || user.status === 'deleted') {
    throw new AppError(403, 'ACCOUNT_DISABLED', 'This account is disabled');
  }
}

async function publicUser(user) {
  const result = {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
  };
  const vendor = await Vendor.findOne({ userId: user._id }).select('status businessName');
  if (vendor) {
    result.vendorStatus = vendor.status;
    result.businessName = vendor.businessName;
  }
  return result;
}

async function respondWithSession(res, user, status = 200) {
  await startSession(res, user);
  const data = { user: await publicUser(user) };
  res.status(status).json({ success: true, data, user: data.user });
}

export async function register(req, res) {
  const { name, email, password, phone, role, businessName, adminCode } = req.body;

  if (role === 'admin') {
    const allowed = env.ADMIN_SIGNUP_CODE && adminCode && safeEqual(adminCode, env.ADMIN_SIGNUP_CODE);
    if (!allowed) throw new AppError(403, 'ADMIN_CODE_INVALID', 'Invalid admin code');
  }
  if (await User.exists({ email })) {
    throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists. Please log in');
  }

  const user = await User.create({
    name,
    email,
    phone,
    passwordHash: await hashPassword(password),
    role,
    consentAt: new Date(),
  });
  if (role === 'vendor') await Vendor.create({ userId: user._id, businessName, status: 'pending' });

  await respondWithSession(res, user, 201);
}

export async function login(req, res) {
  const { email, password, role } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password');
  }
  assertActive(user);
  if (user.role !== role) {
    throw new AppError(403, 'ROLE_MISMATCH', `This account is registered as a ${user.role}, not a ${role}`);
  }

  await respondWithSession(res, user);
}

export async function refresh(req, res) {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) throw new AppError(401, 'REFRESH_INVALID', 'Please log in again');

  const userId = await rotateRefreshToken(token);
  const user = await User.findById(userId);
  if (!user) throw new AppError(401, 'REFRESH_INVALID', 'Please log in again');
  assertActive(user);

  await respondWithSession(res, user);
}

export async function logout(req, res) {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (token) await revokeRefreshToken(token);
  clearSession(res);
  ok(res, null);
}

export async function me(req, res) {
  ok(res, { user: await publicUser(req.user) });
}

export function socketTicket(req, res) {
  ok(res, { ticket: signSocketTicket(req.user), expiresInSeconds: SOCKET_TICKET_SECONDS });
}
