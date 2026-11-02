import { z } from 'zod';
import { ok } from '../utils/respond.js';
import { pointInput } from '../utils/validators.js';
import { REFRESH_COOKIE, refreshCookieOptions, revokeAllForUser } from '../services/tokens.js';

const addressInput = z.object({
  label: z.string().trim().max(30).optional(),
  line1: z.string().trim().min(3).max(200),
  city: z.string().trim().max(60).optional(),
  pincode: z.string().regex(/^\d{6}$/, 'Pincode must be 6 digits').optional(),
  location: pointInput.optional(),
});

const updateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  email: z.email().optional(),
  avatarUrl: z.url().optional(),
  addresses: z.array(addressInput).max(10).optional(),
});

export function getMe(req, res) {
  ok(res, req.user);
}

export async function updateMe(req, res) {
  const data = updateSchema.parse(req.body);
  Object.assign(req.user, data);
  await req.user.save();
  ok(res, req.user);
}

export async function deleteMe(req, res) {
  req.user.status = 'deleted';
  req.user.deletionRequestedAt = new Date();
  await req.user.save();
  await revokeAllForUser(req.user._id);
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
  ok(res, { message: 'Your account deletion request has been received' });
}
