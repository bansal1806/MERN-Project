import { Router } from 'express';
import { listCategories } from '../controllers/categoryController.js';
import * as listings from '../controllers/listingController.js';

const router = Router();

router.get('/categories', listCategories);
router.get('/listings', listings.search);
router.get('/listings/:id', listings.getListing);
router.get('/listings/:id/availability', listings.availability);

export default router;
