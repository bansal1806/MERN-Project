import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.js';
import { requireAuth } from '../middlewares/auth.js';
import { simulatePaymentSchema, verifyPaymentSchema } from '../validators/paymentSchemas.js';
import * as payments from '../controllers/paymentController.js';

const router = Router();

router.post('/verify', requireAuth, validate({ body: verifyPaymentSchema }), asyncHandler(payments.verify));
router.post('/dev/simulate', requireAuth, validate({ body: simulatePaymentSchema }), asyncHandler(payments.simulate));

export const webhookHandler = asyncHandler(payments.webhook);

export default router;
