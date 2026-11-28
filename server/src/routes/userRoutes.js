import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.js';
import { requireAuth } from '../middlewares/auth.js';
import { changePasswordSchema, updateMeSchema } from '../validators/userSchemas.js';
import { loginLimiter } from '../middlewares/rateLimit.js';
import * as users from '../controllers/userController.js';

const router = Router();

router.use(requireAuth);
router.get('/me', users.getMe);
router.patch('/me', validate({ body: updateMeSchema }), asyncHandler(users.updateMe));
router.patch(
  '/me/password',
  loginLimiter,
  validate({ body: changePasswordSchema }),
  asyncHandler(users.changePassword),
);
router.delete('/me', asyncHandler(users.deleteMe));

export default router;
