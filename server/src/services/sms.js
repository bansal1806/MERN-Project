import { env, isProd } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export async function sendSms(phone, text) {
  if (!isProd) {
    if (env.NODE_ENV === 'development') console.log(`[SMS to ${phone}] ${text}`);
    return;
  }
  throw new ApiError(503, 'SMS_NOT_CONFIGURED', 'SMS provider is not configured yet');
}
