import { Booking, Listing, User, Vendor, VendorApplication } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { applyChanges } from '../utils/changes.js';
import { ok } from '../utils/respond.js';
import { randomId } from '../utils/crypto.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { runInTransaction } from '../utils/transaction.js';
import { assertAnotherAdmin } from '../services/accounts.js';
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
  if (req.body.phone === null && req.user.phone && req.user.role === 'vendor') {
    throw new AppError(400, 'PHONE_REQUIRED', 'Vendors need a mobile number so that customers can contact them');
  }
  applyChanges(req.user, req.body);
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

  const removed = {
    name: 'Deleted user',
    email: `deleted-${user.id}@deleted.utsavrent.in`,
    addresses: [],
    passwordHash: await hashPassword(randomId(24)),
    status: 'deleted',
    deletionRequestedAt: new Date(),
  };
  await runInTransaction(async (session) => {
    if (user.role === 'admin') await assertAnotherAdmin(user, session);
    await User.updateOne({ _id: user._id }, { $set: removed, $unset: { phone: 1, avatarUrl: 1 } }, { session });
  });

  await revokeAllForUser(user._id);
  clearSession(res);
  ok(res, { message: 'Your account has been deleted and your personal details removed' });
}
