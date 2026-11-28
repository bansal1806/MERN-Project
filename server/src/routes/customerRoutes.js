import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParams } from '../utils/validators.js';
import { validate } from '../middlewares/validate.js';
import { requireAuth } from '../middlewares/auth.js';
import {
  bookingListQuery,
  cartSchema,
  checkoutSchema,
  claimDisputeSchema,
  reasonSchema,
} from '../validators/bookingSchemas.js';
import { disputeResponseSchema, raiseDisputeSchema } from '../validators/disputeSchemas.js';
import * as cart from '../controllers/cartController.js';
import * as bookings from '../controllers/bookingController.js';
import * as disputes from '../controllers/disputeController.js';

const router = Router();
const byId = validate({ params: idParams });

router.use(['/cart', '/bookings', '/disputes'], requireAuth);

router.get('/cart', asyncHandler(cart.getCart));
router.put('/cart', validate({ body: cartSchema }), asyncHandler(cart.replaceCart));

router.post('/bookings/checkout', validate({ body: checkoutSchema }), asyncHandler(bookings.checkout));
router.get('/bookings', validate({ query: bookingListQuery }), asyncHandler(bookings.listMine));
router.get('/bookings/:id', byId, asyncHandler(bookings.getOne));
router.post('/bookings/:id/cancel', validate({ params: idParams, body: reasonSchema }), asyncHandler(bookings.cancel));
router.post('/bookings/:id/confirm-delivery', byId, asyncHandler(bookings.confirmDelivery));
router.post('/bookings/:id/claim/accept', byId, asyncHandler(bookings.acceptClaim));
router.post(
  '/bookings/:id/claim/dispute',
  validate({ params: idParams, body: claimDisputeSchema }),
  asyncHandler(bookings.disputeClaim),
);
router.post('/bookings/:id/pay-balance', byId, asyncHandler(bookings.payBalance));

router.get('/bookings/:id/dispute', byId, asyncHandler(disputes.forBooking));
router.post('/disputes', validate({ body: raiseDisputeSchema }), asyncHandler(disputes.raise));
router.get('/disputes/:id', byId, asyncHandler(disputes.getOne));
router.post(
  '/disputes/:id/responses',
  validate({ params: idParams, body: disputeResponseSchema }),
  asyncHandler(disputes.respond),
);

export default router;
