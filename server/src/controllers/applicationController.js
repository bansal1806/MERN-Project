import { OPEN_APPLICATION_STATUSES, VendorApplication } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';
import { audit } from '../services/audit.js';
import { notifyAdmins } from '../services/notify.js';
import { createVendorAccount, replaceTemporaryPassword } from '../services/accounts.js';

async function saveUnlessOpen(details) {
  try {
    await VendorApplication.create(details);
    return true;
  } catch (err) {
    if (err?.code === 11000) return false;
    throw err;
  }
}

export async function submitApplication(req, res) {
  const { consent, ...details } = req.body;
  if (await saveUnlessOpen({ ...details, consentAt: new Date() })) {
    await notifyAdmins({
      type: 'vendor',
      title: 'New vendor application',
      body: `${details.businessName} wants to join.`,
      link: '/admin/applications',
    }).catch((err) => console.error(`[applications] could not notify admins: ${err.message}`));
  }
  ok(res, { message: 'We have your application and will contact you after reviewing it.' }, { status: 201 });
}

export async function listApplications(req, res) {
  const { status, page, limit } = req.query;
  const [rows, total] = await Promise.all([
    VendorApplication.find({ status })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('userId', 'mustChangePassword isBlocked status'),
    VendorApplication.countDocuments({ status }),
  ]);
  const data = rows.map((row) => {
    const account = row.userId;
    return {
      ...row.toJSON(),
      userId: account?.id,
      canReplacePassword: Boolean(account?.mustChangePassword && !account.isBlocked && account.status === 'active'),
    };
  });
  ok(res, data, { meta: { page, limit, total } });
}

export async function reviewApplication(req, res) {
  const { status, note } = req.body;
  const application = await VendorApplication.findOneAndUpdate(
    { _id: req.params.id, status: { $in: OPEN_APPLICATION_STATUSES } },
    { status, adminNote: note, reviewedBy: req.user._id, reviewedAt: new Date() },
    { returnDocument: 'after' },
  );
  if (!application) {
    throw new AppError(409, 'APPLICATION_CLOSED', 'This application was not found or has already been handled');
  }
  await audit(req.user, `application.${status}`, 'vendor_application', application.id, { note });
  ok(res, application);
}

function sendCredentials(res, { application, credentials }, status) {
  res.set('Cache-Control', 'no-store');
  ok(res, { application, credentials }, { status });
}

export async function createAccount(req, res) {
  const result = await createVendorAccount(req.params.id, req.user);
  await audit(req.user, 'application.account_created', 'vendor_application', result.application.id, {
    vendorId: result.vendor.id,
  });
  sendCredentials(res, result, 201);
}

export async function replacePassword(req, res) {
  const result = await replaceTemporaryPassword(req.params.id);
  await audit(req.user, 'application.password_replaced', 'vendor_application', result.application.id);
  sendCredentials(res, result, 200);
}
