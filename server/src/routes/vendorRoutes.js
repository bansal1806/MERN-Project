import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.js';
import * as vendors from '../controllers/vendorController.js';

const router = Router();

router.post('/apply', requireAuth, vendors.apply);
router.get('/me', requireAuth, vendors.getMyVendor);
router.patch('/me', requireAuth, vendors.updateMyVendor);
router.get('/:id', vendors.getPublicVendor);

export default router;
