import { User, Vendor } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ACCESS_COOKIE, verifyAccessToken } from '../services/tokens.js';

const ALLOWED_BEFORE_PASSWORD_CHANGE = new Set(['GET /api/v1/auth/me', 'PATCH /api/v1/users/me/password']);

export const requireAuth = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) throw new AppError(401, 'UNAUTHENTICATED', 'Please log in');

  const payload = verifyAccessToken(token);
  const user = await User.findById(payload.sub);
  if (!user || user.isBlocked || user.status === 'deleted') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Account not available');
  }
  if (user.mustChangePassword && !ALLOWED_BEFORE_PASSWORD_CHANGE.has(`${req.method} ${req.baseUrl}${req.path}`)) {
    throw new AppError(403, 'PASSWORD_CHANGE_REQUIRED', 'Choose a new password before you continue');
  }
  req.user = user;
  next();
});

export function requireRole(...roles) {
  const middleware = (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(new AppError(403, 'FORBIDDEN', 'You do not have access to this'));
    }
    next();
  };
  middleware.roles = roles;
  return middleware;
}

export const requireVendor = asyncHandler(async (req, res, next) => {
  const vendor = await Vendor.findOne({ userId: req.user._id });
  if (vendor?.status !== 'approved') {
    throw new AppError(403, 'VENDOR_NOT_APPROVED', 'Your vendor account is not approved yet');
  }
  req.vendor = vendor;
  next();
});

requireAuth.requiresAuth = true;
requireVendor.requiresApprovedVendor = true;
