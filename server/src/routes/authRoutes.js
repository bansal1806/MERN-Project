import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import * as auth from '../controllers/authController.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  skip: () => env.NODE_ENV === 'test',
  handler: (req, res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many attempts, try again later')),
});

router.post('/register', authLimiter, auth.register);
router.post('/login', authLimiter, auth.login);
router.post('/otp/send', authLimiter, auth.sendOtp);
router.post('/otp/verify', authLimiter, auth.verifyOtp);
router.post('/refresh', auth.refresh);
router.post('/logout', auth.logout);

export default router;
