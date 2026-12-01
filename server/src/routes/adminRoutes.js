import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParams } from '../utils/validators.js';
import { validate } from '../middlewares/validate.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import {
  adminBookingQuery,
  auditQuery,
  couponCreateSchema,
  couponListQuery,
  couponUpdateSchema,
  disputeListQuery,
  kycParams,
  kycVerifySchema,
  featuredSchema,
  listingListQuery,
  listingStatusSchema,
  opsCheckSchema,
  settingsSchema,
  summaryQuery,
  timeseriesQuery,
  topCategoriesQuery,
  userListQuery,
  userStatusSchema,
  vendorListQuery,
  vendorStatusSchema,
} from '../validators/adminSchemas.js';
import { resolveDisputeSchema } from '../validators/disputeSchemas.js';
import { createCategorySchema, updateCategorySchema } from '../validators/categorySchemas.js';
import { bookingIdParams, paymentListQuery, payoutListQuery } from '../validators/paymentSchemas.js';
import { applicationListQuery, applicationReviewSchema } from '../validators/applicationSchemas.js';
import * as applications from '../controllers/applicationController.js';
import * as admin from '../controllers/adminController.js';
import * as payments from '../controllers/paymentController.js';
import { vendorKyc } from '../controllers/uploadController.js';
import { createCategory, listAllCategories, updateCategory } from '../controllers/categoryController.js';
import { invalidateCatalog } from '../services/cache.js';

const router = Router();
const byId = validate({ params: idParams });

router.use(requireAuth, requireRole('admin'));

router.get(
  '/vendor-applications',
  validate({ query: applicationListQuery }),
  asyncHandler(applications.listApplications),
);
router.patch(
  '/vendor-applications/:id',
  validate({ params: idParams, body: applicationReviewSchema }),
  asyncHandler(applications.reviewApplication),
);
router.post('/vendor-applications/:id/account', byId, asyncHandler(applications.createAccount));
router.post('/vendor-applications/:id/password', byId, asyncHandler(applications.replacePassword));

router.get('/vendors', validate({ query: vendorListQuery }), asyncHandler(admin.listVendors));
router.patch(
  '/vendors/:id/status',
  validate({ params: idParams, body: vendorStatusSchema }),
  asyncHandler(admin.setVendorStatus),
);
router.get('/vendors/:id/kyc', byId, asyncHandler(vendorKyc));
router.patch(
  '/vendors/:id/kyc/:kind',
  validate({ params: kycParams, body: kycVerifySchema }),
  asyncHandler(admin.verifyKycDoc),
);

router.get('/listings', validate({ query: listingListQuery }), asyncHandler(admin.listListings));
router.patch(
  '/listings/:id/status',
  validate({ params: idParams, body: listingStatusSchema }),
  asyncHandler(admin.setListingStatus),
);
router.patch(
  '/listings/:id/featured',
  validate({ params: idParams, body: featuredSchema }),
  asyncHandler(admin.setFeatured),
);

router.get('/bookings', validate({ query: adminBookingQuery }), asyncHandler(admin.listBookings));
router.post(
  '/bookings/:id/ops-check',
  validate({ params: idParams, body: opsCheckSchema }),
  asyncHandler(admin.completeOpsCheck),
);

router.get('/disputes', validate({ query: disputeListQuery }), asyncHandler(admin.listDisputes));
router.patch(
  '/disputes/:id/resolve',
  validate({ params: idParams, body: resolveDisputeSchema }),
  asyncHandler(admin.resolveDispute),
);

router.get('/categories', asyncHandler(listAllCategories));
router.post('/categories', invalidateCatalog, validate({ body: createCategorySchema }), asyncHandler(createCategory));
router.patch(
  '/categories/:id',
  invalidateCatalog,
  validate({ params: idParams, body: updateCategorySchema }),
  asyncHandler(updateCategory),
);

router.get('/settings', admin.getSettings);
router.patch('/settings', validate({ body: settingsSchema }), asyncHandler(admin.patchSettings));
router.post('/settings/reset', asyncHandler(admin.restoreSettings));

router.get('/coupons', validate({ query: couponListQuery }), asyncHandler(admin.listCoupons));
router.post('/coupons', validate({ body: couponCreateSchema }), asyncHandler(admin.createCoupon));
router.patch(
  '/coupons/:id',
  validate({ params: idParams, body: couponUpdateSchema }),
  asyncHandler(admin.updateCoupon),
);
router.delete('/coupons/:id', byId, asyncHandler(admin.deactivateCoupon));

router.get('/users', validate({ query: userListQuery }), asyncHandler(admin.listUsers));
router.patch(
  '/users/:id/status',
  validate({ params: idParams, body: userStatusSchema }),
  asyncHandler(admin.setUserStatus),
);

router.get('/reports/summary', validate({ query: summaryQuery }), asyncHandler(admin.summary));
router.get('/reports/timeseries', validate({ query: timeseriesQuery }), asyncHandler(admin.reportTimeseries));
router.get('/reports/top-categories', validate({ query: topCategoriesQuery }), asyncHandler(admin.reportTopCategories));
router.get('/audit-logs', validate({ query: auditQuery }), asyncHandler(admin.listAuditLogs));

router.get('/payments', validate({ query: paymentListQuery }), asyncHandler(payments.listPayments));
router.get('/webhooks', asyncHandler(payments.listWebhookEvents));
router.get('/payouts', validate({ query: payoutListQuery }), asyncHandler(payments.listPayouts));
router.post('/payouts/:bookingId/release', validate({ params: bookingIdParams }), asyncHandler(payments.release));

export default router;
