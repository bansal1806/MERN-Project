import { Router } from 'express';
import mongoose from 'mongoose';
import authRoutes from './authRoutes.js';
import userRoutes from './userRoutes.js';
import vendorRoutes from './vendorRoutes.js';
import catalogRoutes from './catalogRoutes.js';
import vendorAreaRoutes from './vendorAreaRoutes.js';
import customerRoutes from './customerRoutes.js';
import adminRoutes from './adminRoutes.js';
import paymentRoutes from './paymentRoutes.js';
import uploadRoutes from './uploadRoutes.js';
import engagementRoutes from './engagementRoutes.js';
import serviceRoutes from './serviceRoutes.js';
import { storageMode } from '../services/storage.js';
import { cacheMode } from '../services/cache.js';
import { getGateway } from '../services/gateway.js';

const router = Router();

export function health(req, res) {
  res.json({
    success: true,
    data: {
      status: 'ok',
      db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      payments: getGateway().mode,
      storage: storageMode(),
      cache: cacheMode(),
      uptimeSeconds: Math.round(process.uptime()),
    },
  });
}

router.get('/health', health);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/vendors', vendorRoutes);
router.use('/vendor', vendorAreaRoutes);
router.use('/admin', adminRoutes);
router.use('/payments', paymentRoutes);
router.use('/uploads', uploadRoutes);
router.use('/', catalogRoutes);
router.use('/', serviceRoutes);
router.use('/', engagementRoutes);
router.use('/', customerRoutes);

export default router;
