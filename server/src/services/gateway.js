import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { safeEqual, randomId } from '../utils/crypto.js';

export const FAKE_KEY_SECRET = 'fake_key_secret_for_local_dev';
export const FAKE_WEBHOOK_SECRET = 'fake_webhook_secret_for_local_dev';

const keySecret = () => env.RAZORPAY_KEY_SECRET ?? FAKE_KEY_SECRET;
const webhookSecret = () => env.RAZORPAY_WEBHOOK_SECRET ?? FAKE_WEBHOOK_SECRET;

export function hmac(data, secret) {
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
}

function razorpayGateway() {
  const client = new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET });
  return {
    mode: 'razorpay',
    keyId: env.RAZORPAY_KEY_ID,
    async createOrder({ amount, receipt, notes }) {
      return client.orders.create({ amount, currency: 'INR', receipt, notes });
    },
    async refund(paymentId, { amount, notes }) {
      return client.payments.refund(paymentId, { amount, notes, speed: 'normal' });
    },
  };
}

function fakeGateway() {
  return {
    mode: 'fake',
    keyId: 'rzp_test_fake',
    async createOrder({ amount, receipt, notes }) {
      return { id: `order_fake_${randomId(8)}`, amount, currency: 'INR', receipt, notes, status: 'created' };
    },
    async refund(paymentId, { amount }) {
      return { id: `rfnd_fake_${randomId(8)}`, payment_id: paymentId, amount, status: 'processed' };
    },
  };
}

let gateway = env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET ? razorpayGateway() : fakeGateway();

export function getGateway() {
  return gateway;
}

export function setGateway(next) {
  gateway = next;
}

export function signPayment(orderId, paymentId, secret = keySecret()) {
  return hmac(`${orderId}|${paymentId}`, secret);
}

export function verifyPaymentSignature({ orderId, paymentId, signature }) {
  if (!safeEqual(signPayment(orderId, paymentId), signature)) {
    throw new AppError(400, 'INVALID_SIGNATURE', 'Payment signature does not match');
  }
}

export function verifyWebhookSignature(rawBody, signature) {
  if (!signature || !safeEqual(hmac(rawBody, webhookSecret()), signature)) {
    throw new AppError(400, 'INVALID_SIGNATURE', 'Webhook signature does not match');
  }
}
