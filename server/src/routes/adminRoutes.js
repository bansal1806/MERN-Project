import { Router } from 'express';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import * as admin from '../controllers/adminController.js';
import { createCategory, updateCategory } from '../controllers/categoryController.js';

const router = Router();

router.use(requireAuth, requireRole('admin'));

router.get('/vendors', admin.listVendors);
router.patch('/vendors/:id/status', admin.setVendorStatus);
router.get('/listings', admin.listListings);
router.patch('/listings/:id/status', admin.setListingStatus);
router.get('/bookings', admin.listBookings);
router.get('/disputes', admin.listDisputes);
router.patch('/disputes/:id/resolve', admin.resolveDispute);
router.post('/categories', createCategory);
router.patch('/categories/:id', updateCategory);
router.get('/reports/summary', admin.summary);

export default router;
