import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.js';
import { requireAuth } from '../middlewares/auth.js';
import { loginLimiter, registerLimiter } from '../middlewares/rateLimit.js';
import { loginSchema, registerSchema } from '../validators/authSchemas.js';
import * as auth from '../controllers/authController.js';

const router = Router();

router.post('/register', registerLimiter, validate({ body: registerSchema }), asyncHandler(auth.register));
router.post('/login', loginLimiter, validate({ body: loginSchema }), asyncHandler(auth.login));
router.post('/refresh', asyncHandler(auth.refresh));
router.post('/logout', asyncHandler(auth.logout));
router.get('/me', requireAuth, asyncHandler(auth.me));
router.get('/socket-ticket', requireAuth, auth.socketTicket);

export default router;
