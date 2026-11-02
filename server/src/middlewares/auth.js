import { User, Vendor } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../services/tokens.js';

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new ApiError(401, 'UNAUTHENTICATED', 'Please log in');

  const payload = verifyAccessToken(token);
  const user = await User.findById(payload.sub);
  if (!user || user.isBlocked || user.status === 'deleted') {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Account not available');
  }
  req.user = user;
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user.roles.some((r) => roles.includes(r))) {
      throw new ApiError(403, 'FORBIDDEN', 'You do not have access to this');
    }
    next();
  };
}

export async function requireVendor(req, res, next) {
  const vendor = await Vendor.findOne({ userId: req.user._id });
  if (vendor?.status !== 'approved') {
    throw new ApiError(403, 'VENDOR_NOT_APPROVED', 'Your vendor account is not approved yet');
  }
  req.vendor = vendor;
  next();
}
