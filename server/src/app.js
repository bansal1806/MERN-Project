import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import mongoSanitize from 'express-mongo-sanitize';
import swaggerUi from 'swagger-ui-express';

import { env, clientOrigins } from './config/env.js';
import routes, { health } from './routes/index.js';
import authRoutes from './routes/authRoutes.js';
import { webhookHandler } from './routes/paymentRoutes.js';
import { apiLimiter } from './middlewares/rateLimit.js';
import { originGuard } from './middlewares/originGuard.js';
import { notFound, errorHandler } from './middlewares/errorHandler.js';
import { buildOpenApi } from './docs/openapi.js';
import { startNotifications } from './services/notify.js';

const app = express();

app.set('trust proxy', env.TRUST_PROXY_HOPS);

let openApi = null;
const getOpenApi = () => (openApi ??= buildOpenApi(app));
app.get('/api-docs.json', (req, res) => res.json(getOpenApi()));
app.use('/api-docs', helmet({ contentSecurityPolicy: false }), swaggerUi.serve, (req, res, next) =>
  swaggerUi.setup(getOpenApi(), { customSiteTitle: 'Utsav Rent API' })(req, res, next),
);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: clientOrigins, credentials: true }));
app.use(originGuard);
app.post('/api/v1/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }), webhookHandler);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(mongoSanitize());
if (env.NODE_ENV === 'development') app.use(morgan('dev'));

app.get('/health', health);
app.use('/api', apiLimiter);
app.use('/api/v1', routes);
app.use('/api/auth', authRoutes);

app.use(notFound);
app.use(errorHandler);

startNotifications();

export default app;
