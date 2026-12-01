import { Booking, Listing, User, Vendor, VendorApplication } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';
import { randomId } from '../utils/crypto.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { clearSession, revokeAllForUser, startSession } from '../services/tokens.js';

const OPEN_STATUSES = [
  'awaiting_payment',
  'pending_vendor',
  'confirmed',
  'delivered',
  'in_use',
  'returned',
  'disputed',
];

export function getMe(req, res) {
  ok(res, req.user);
}

export async function updateMe(req, res) {
  Object.assign(req.user, req.body);
  await req.user.save();
  ok(res, req.user);
}

export async function changePassword(req, res) {
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await verifyPassword(req.body.currentPassword, user.passwordHash))) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Your current password is incorrect');
  }
  user.passwordHash = await hashPassword(req.body.newPassword);
  user.mustChangePassword = false;
  await user.save();
  await revokeAllForUser(user._id);
  await startSession(res, user);
  ok(res, { message: 'Password changed. Other devices have been signed out.' });
}

export async function deleteMe(req, res) {
  const user = req.user;
  const vendor = await Vendor.findOne({ userId: user._id });
  const open = await Booking.exists({
    status: { $in: OPEN_STATUSES },
    $or: [{ customerId: user._id }, ...(vendor ? [{ vendorId: vendor._id }] : [])],
  });
  if (open) {
    throw new AppError(409, 'ACTIVE_BOOKINGS', 'Finish or cancel your active bookings before deleting your account');
  }

  if (vendor) {
    vendor.status = 'suspended';
    vendor.statusReason = 'Owner deleted their account';
    vendor.payout = {};
    await vendor.save();
    await Listing.updateMany(
      { vendorId: vendor._id, status: { $in: ['active', 'pending_review'] } },
      { status: 'paused' },
    );
  }

  await VendorApplication.deleteMany({ userId: user._id });

  user.name = 'Deleted user';
  user.email = `deleted-${user.id}@deleted.utsavrent.in`;
  user.phone = undefined;
  user.avatarUrl = undefined;
  user.addresses = [];
  user.passwordHash = await hashPassword(randomId(24));
  user.status = 'deleted';
  user.deletionRequestedAt = new Date();
  await user.save();

  await revokeAllForUser(user._id);
  clearSession(res);
  ok(res, { message: 'Your account has been deleted and your personal details removed' });
}
