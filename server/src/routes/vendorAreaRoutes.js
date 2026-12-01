import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParams } from '../utils/validators.js';
import { validate } from '../middlewares/validate.js';
import { requireAuth, requireRole, requireVendor } from '../middlewares/auth.js';
import {
  availabilityQuery,
  blockSchema,
  createListingSchema,
  unblockSchema,
  updateListingSchema,
} from '../validators/listingSchemas.js';
import {
  bookingListQuery,
  conditionSchema,
  deliverSchema,
  earningsQuery,
  reasonSchema,
  returnSchema,
} from '../validators/bookingSchemas.js';
import * as listings from '../controllers/vendorListingController.js';
import { invalidateCatalog } from '../services/cache.js';
import * as bookings from '../controllers/vendorBookingController.js';

const router = Router();
const byId = validate({ params: idParams });

router.use(requireAuth, requireRole('vendor'), requireVendor);

router.use('/listings', invalidateCatalog);
router.get('/listings', asyncHandler(listings.listMine));
router.post('/listings', validate({ body: createListingSchema }), asyncHandler(listings.create));
router.patch('/listings/:id', validate({ params: idParams, body: updateListingSchema }), asyncHandler(listings.update));
router.delete('/listings/:id', byId, asyncHandler(listings.pause));
router.post(
  '/listings/:id/blocks',
  validate({ params: idParams, body: blockSchema }),
  asyncHandler(listings.addBlocks),
);
router.post(
  '/listings/:id/blocks/remove',
  validate({ params: idParams, body: unblockSchema }),
  asyncHandler(listings.removeBlocks),
);

router.get(
  '/listings/:id/availability',
  validate({ params: idParams, query: availabilityQuery }),
  asyncHandler(listings.calendar),
);

router.get('/bookings', validate({ query: bookingListQuery }), asyncHandler(bookings.list));
router.get('/bookings/:id', byId, asyncHandler(bookings.getOne));
router.post('/bookings/:id/accept', byId, asyncHandler(bookings.accept));
router.post('/bookings/:id/reject', validate({ params: idParams, body: reasonSchema }), asyncHandler(bookings.reject));
router.post(
  '/bookings/:id/deliver',
  validate({ params: idParams, body: deliverSchema }),
  asyncHandler(bookings.deliver),
);
router.post(
  '/bookings/:id/return',
  validate({ params: idParams, body: returnSchema }),
  asyncHandler(bookings.markReturn),
);

router.post(
  '/bookings/:id/condition',
  validate({ params: idParams, body: conditionSchema }),
  asyncHandler(bookings.condition),
);

router.get('/earnings', validate({ query: earningsQuery }), asyncHandler(bookings.earnings));

export default router;
