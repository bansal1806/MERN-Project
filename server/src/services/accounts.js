import crypto from 'node:crypto';
import { Counter, OPEN_APPLICATION_STATUSES, User, Vendor, VendorApplication } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { hashPassword } from '../utils/password.js';
import { runInTransaction } from '../utils/transaction.js';
import { revokeAllForUser } from './tokens.js';

const PASSWORD_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const PASSWORD_LENGTH = 14;

function temporaryPassword() {
  const pick = () => PASSWORD_CHARS[crypto.randomInt(PASSWORD_CHARS.length)];
  return Array.from({ length: PASSWORD_LENGTH }, pick).join('');
}

async function findApplication(id, session = null) {
  const application = await VendorApplication.findById(id).session(session);
  if (!application) throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Vendor application not found');
  return application;
}

export async function createVendorAccount(applicationId, admin) {
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);

  const result = await runInTransaction(async (session) => {
    const application = await findApplication(applicationId, session);
    if (!OPEN_APPLICATION_STATUSES.includes(application.status)) {
      throw new AppError(409, 'APPLICATION_CLOSED', 'This application has already been handled');
    }
    const { name, email, phone, businessName, vendorType, address, description, consentAt } = application;
    if (await User.exists({ $or: [{ email }, { phone }] }).session(session)) {
      throw new AppError(
        409,
        'ACCOUNT_EXISTS',
        'Another account already uses this email or phone number. Reject this application and ask them to apply again with different details',
      );
    }

    const [user] = await User.create(
      [{ name, email, phone, passwordHash, role: 'vendor', consentAt, mustChangePassword: true }],
      { session },
    );
    const [vendor] = await Vendor.create(
      [{ userId: user._id, businessName, vendorType, address, description, status: 'pending' }],
      { session },
    );
    application.set({ status: 'account_created', userId: user._id, reviewedBy: admin._id, reviewedAt: new Date() });
    await application.save({ session });
    return { application, vendor };
  });

  return { ...result, credentials: { email: result.application.email, password } };
}

export async function replaceTemporaryPassword(applicationId) {
  const application = await findApplication(applicationId);
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  const user =
    application.userId &&
    (await User.findOneAndUpdate(
      { _id: application.userId, mustChangePassword: true, status: 'active', isBlocked: false },
      { passwordHash },
      { returnDocument: 'after' },
    ));
  if (!user) {
    throw new AppError(
      409,
      'PASSWORD_NOT_REPLACEABLE',
      'A temporary password can only be replaced on an active account, before the vendor chooses their own',
    );
  }
  await revokeAllForUser(user._id);
  return { application, credentials: { email: user.email, password } };
}

export async function assertAnotherAdmin(user, session) {
  await Counter.findOneAndUpdate({ _id: 'admin-removals' }, { $inc: { seq: 1 } }, { upsert: true, session });
  const another = await User.exists({
    _id: { $ne: user._id },
    role: 'admin',
    status: 'active',
    isBlocked: false,
    mustChangePassword: { $ne: true },
  }).session(session);
  if (!another) {
    throw new AppError(
      409,
      'LAST_ADMIN',
      'You are the only admin who can log in. Add another admin and ask them to log in before deleting your account',
    );
  }
}

export async function createAdminAccount({ name, email }) {
  if (await User.exists({ email })) {
    throw new AppError(409, 'ACCOUNT_EXISTS', 'An account with this email already exists');
  }
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  await User.create({ name, email, passwordHash, role: 'admin', mustChangePassword: true });
  return { email, password };
}
