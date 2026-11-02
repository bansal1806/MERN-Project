import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.js';
import * as users from '../controllers/userController.js';

const router = Router();

router.use(requireAuth);
router.get('/me', users.getMe);
router.patch('/me', users.updateMe);
router.delete('/me', users.deleteMe);

export default router;
