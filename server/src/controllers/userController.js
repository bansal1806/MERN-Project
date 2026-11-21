import { ok } from '../utils/respond.js';
import { clearSession, revokeAllForUser } from '../services/tokens.js';

export function getMe(req, res) {
  ok(res, req.user);
}

export async function updateMe(req, res) {
  Object.assign(req.user, req.body);
  await req.user.save();
  ok(res, req.user);
}

export async function deleteMe(req, res) {
  req.user.status = 'deleted';
  req.user.deletionRequestedAt = new Date();
  await req.user.save();
  await revokeAllForUser(req.user._id);
  clearSession(res);
  ok(res, { message: 'Your account deletion request has been received' });
}
