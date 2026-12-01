import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParams } from '../utils/validators.js';
import { validate } from '../middlewares/validate.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { applySchema, updateVendorSchema } from '../validators/vendorSchemas.js';
import { applicationLimiter } from '../middlewares/rateLimit.js';
import { applicationSchema } from '../validators/applicationSchemas.js';
import { submitApplication } from '../controllers/applicationController.js';
import * as vendors from '../controllers/vendorController.js';

const router = Router();

router.post(
  '/applications',
  applicationLimiter,
  validate({ body: applicationSchema }),
  asyncHandler(submitApplication),
);
router.post('/apply', requireAuth, requireRole('vendor'), validate({ body: applySchema }), asyncHandler(vendors.apply));
router.get('/me', requireAuth, asyncHandler(vendors.getMyVendor));
router.patch('/me', requireAuth, validate({ body: updateVendorSchema }), asyncHandler(vendors.updateMyVendor));
router.get('/:id', validate({ params: idParams }), asyncHandler(vendors.getPublicVendor));

export default router;
