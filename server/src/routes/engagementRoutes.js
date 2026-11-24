import { Router } from 'express';
import { z } from 'zod';
import { Notification } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ok } from '../utils/respond.js';
import { day, idParams, pagination } from '../utils/validators.js';
import { validate } from '../middlewares/validate.js';
import { requireAuth } from '../middlewares/auth.js';
import { listMessages, sendMessage } from '../services/chat.js';

const router = Router();

const notificationQuery = pagination.extend({ unread: z.enum(['true', 'false']).optional() });
const messageQuery = z.object({ before: day.optional(), limit: z.coerce.number().int().min(1).max(100).default(50) });
const messageBody = z.object({ body: z.string().trim().min(1).max(2000) });

router.use(['/notifications', '/threads'], requireAuth);

router.get(
  '/notifications',
  validate({ query: notificationQuery }),
  asyncHandler(async (req, res) => {
    const { page, limit, unread } = req.query;
    const filter = { userId: req.user._id };
    if (unread === 'true') filter.read = false;
    const [rows, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({ userId: req.user._id, read: false }),
    ]);
    ok(res, rows, { meta: { page, limit, total, unreadCount } });
  }),
);

router.patch(
  '/notifications/:id/read',
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const row = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { read: true },
      { returnDocument: 'after' },
    );
    if (!row) throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
    ok(res, row);
  }),
);

router.post(
  '/notifications/read-all',
  asyncHandler(async (req, res) => {
    const result = await Notification.updateMany({ userId: req.user._id, read: false }, { read: true });
    ok(res, { updated: result.modifiedCount });
  }),
);

router.get(
  '/threads/:id/messages',
  validate({ params: idParams, query: messageQuery }),
  asyncHandler(async (req, res) => {
    ok(res, await listMessages(req.user, req.params.id, req.query));
  }),
);

router.post(
  '/threads/:id/messages',
  validate({ params: idParams, body: messageBody }),
  asyncHandler(async (req, res) => {
    ok(res, await sendMessage(req.user, req.params.id, req.body.body), { status: 201 });
  }),
);

export default router;
