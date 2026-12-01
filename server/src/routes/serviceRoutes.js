import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParams, pagination } from '../utils/validators.js';
import { validate } from '../middlewares/validate.js';
import { requireAuth, requireRole, requireVendor } from '../middlewares/auth.js';
import {
  acceptQuoteSchema,
  counterSchema,
  geocodeQuery,
  organisationSchema,
  organisationUpdateSchema,
  quoteSchema,
  requirementSchema,
  reviewListQuery,
  reviewSchema,
} from '../validators/serviceSchemas.js';
import * as service from '../controllers/serviceController.js';

const router = Router();
const vendorOnly = [requireAuth, requireRole('vendor'), requireVendor];
const customerOnly = [requireAuth, requireRole('customer')];
const geocodeLimiter = rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false });

router.post(
  '/requirements',
  customerOnly,
  validate({ body: requirementSchema }),
  asyncHandler(service.createRequirement),
);
router.get('/requirements', vendorOnly, validate({ query: pagination }), asyncHandler(service.listOpenRequirements));
router.get('/requirements/mine', customerOnly, asyncHandler(service.listMyRequirements));
router.post(
  '/requirements/:id/quotes',
  vendorOnly,
  validate({ params: idParams, body: quoteSchema }),
  asyncHandler(service.quote),
);

router.post(
  '/quotes/:id/counter',
  requireAuth,
  validate({ params: idParams, body: counterSchema }),
  asyncHandler(service.counter),
);
router.post(
  '/quotes/:id/accept',
  customerOnly,
  validate({ params: idParams, body: acceptQuoteSchema }),
  asyncHandler(service.accept),
);
router.post('/quotes/:id/agree', requireAuth, validate({ params: idParams }), asyncHandler(service.agree));
router.post('/quotes/:id/reject', requireAuth, validate({ params: idParams }), asyncHandler(service.reject));

router.post('/reviews', customerOnly, validate({ body: reviewSchema }), asyncHandler(service.review));
router.get(
  '/vendors/:id/reviews',
  validate({ params: idParams, query: reviewListQuery }),
  asyncHandler(service.vendorReviews),
);
router.get(
  '/listings/:id/reviews',
  validate({ params: idParams, query: reviewListQuery }),
  asyncHandler(service.listingReviews),
);

router.post(
  '/organisations',
  customerOnly,
  validate({ body: organisationSchema }),
  asyncHandler(service.createOrganisation),
);
router.get('/organisations/me', requireAuth, asyncHandler(service.getOrganisation));
router.patch(
  '/organisations/me',
  requireAuth,
  validate({ body: organisationUpdateSchema }),
  asyncHandler(service.updateOrganisation),
);

router.get('/bookings/:id/invoice', requireAuth, validate({ params: idParams }), asyncHandler(service.invoice));
router.get('/geocode', geocodeLimiter, validate({ query: geocodeQuery }), asyncHandler(service.geocode));

export default router;
