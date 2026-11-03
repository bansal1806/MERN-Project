import { Router } from 'express';
import { requireAuth, requireRole, requireVendor } from '../middlewares/auth.js';
import * as listings from '../controllers/vendorListingController.js';
import * as bookings from '../controllers/vendorBookingController.js';

const router = Router();

router.use(requireAuth, requireRole('vendor'), requireVendor);

router.get('/listings', listings.listMine);
router.post('/listings', listings.create);
router.patch('/listings/:id', listings.update);
router.delete('/listings/:id', listings.pause);
router.post('/listings/:id/blocks', listings.addBlocks);

router.get('/bookings', bookings.list);
router.get('/bookings/:id', bookings.getOne);
router.post('/bookings/:id/accept', bookings.accept);
router.post('/bookings/:id/reject', bookings.reject);
router.post('/bookings/:id/deliver', bookings.deliver);
router.post('/bookings/:id/return', bookings.markReturn);

router.get('/earnings', bookings.earnings);

export default router;
