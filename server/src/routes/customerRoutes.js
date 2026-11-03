import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.js';
import * as cart from '../controllers/cartController.js';
import * as bookings from '../controllers/bookingController.js';
import * as disputes from '../controllers/disputeController.js';

const router = Router();

router.use(['/cart', '/bookings', '/disputes'], requireAuth);

router.get('/cart', cart.getCart);
router.put('/cart', cart.replaceCart);

router.post('/bookings/checkout', bookings.checkout);
router.get('/bookings', bookings.listMine);
router.get('/bookings/:id', bookings.getOne);
router.post('/bookings/:id/cancel', bookings.cancel);
router.post('/bookings/:id/confirm-delivery', bookings.confirmDelivery);

router.post('/disputes', disputes.raise);
router.get('/disputes/:id', disputes.getOne);
router.post('/disputes/:id/responses', disputes.respond);

export default router;
