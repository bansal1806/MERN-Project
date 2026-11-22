import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.js';
import { requireAuth } from '../middlewares/auth.js';
import { acceptFiles, PURPOSES } from '../middlewares/upload.js';
import * as uploads from '../controllers/uploadController.js';

const router = Router();

const signSchema = z.object({ purpose: z.enum(Object.keys(PURPOSES)) });
const localQuery = z.object({ expires: z.string().optional(), sig: z.string().optional() });

router.post('/', requireAuth, acceptFiles, asyncHandler(uploads.upload));
router.post('/sign', requireAuth, validate({ body: signSchema }), uploads.sign);
router.get('/local/:id', validate({ query: localQuery }), uploads.serveLocal);

export default router;
