import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParams } from '../utils/validators.js';
import { validate } from '../middlewares/validate.js';
import { requireAuth } from '../middlewares/auth.js';
import { applySchema, updateVendorSchema } from '../validators/vendorSchemas.js';
import * as vendors from '../controllers/vendorController.js';

const router = Router();

router.post('/apply', requireAuth, validate({ body: applySchema }), asyncHandler(vendors.apply));
router.get('/me', requireAuth, asyncHandler(vendors.getMyVendor));
router.patch('/me', requireAuth, validate({ body: updateVendorSchema }), asyncHandler(vendors.updateMyVendor));
router.get('/:id', validate({ params: idParams }), asyncHandler(vendors.getPublicVendor));

export default router;
