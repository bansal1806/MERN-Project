import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParams } from '../utils/validators.js';
import { validate } from '../middlewares/validate.js';
import { availabilityQuery, searchQuery } from '../validators/listingSchemas.js';
import { listCategories } from '../controllers/categoryController.js';
import { cacheResponse } from '../services/cache.js';
import * as listings from '../controllers/listingController.js';

const router = Router();

router.get('/categories', cacheResponse('categories', 300), asyncHandler(listCategories));
router.get('/listings', validate({ query: searchQuery }), cacheResponse('search', 60), asyncHandler(listings.search));
router.get('/listings/:id', validate({ params: idParams }), asyncHandler(listings.getListing));
router.get(
  '/listings/:id/availability',
  validate({ params: idParams, query: availabilityQuery }),
  asyncHandler(listings.availability),
);

export default router;
