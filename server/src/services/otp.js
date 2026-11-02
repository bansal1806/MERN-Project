import { Otp } from '../models/index.js';
import { settings } from '../config/settings.js';
import { ApiError } from '../utils/ApiError.js';
import { sha256, safeEqual, randomOtp } from '../utils/crypto.js';
import { sendSms } from './sms.js';

const hashFor = (phone, code) => sha256(`${phone}:${code}`);

export async function sendOtp(phone) {
  const since = new Date(Date.now() - settings.otpWindowMinutes * 60 * 1000);
  const recent = await Otp.countDocuments({ phone, createdAt: { $gte: since } });
  if (recent >= settings.otpMaxPerWindow) {
    throw new ApiError(429, 'OTP_RATE_LIMIT', `Too many OTPs. Try again in ${settings.otpWindowMinutes} minutes`);
  }

  const code = randomOtp();
  await Otp.create({
    phone,
    codeHash: hashFor(phone, code),
    expiresAt: new Date(Date.now() + settings.otpTtlMinutes * 60 * 1000),
  });
  await sendSms(phone, `Your Utsav Rent OTP is ${code}. It is valid for ${settings.otpTtlMinutes} minutes.`);
  return code;
}

export async function verifyOtp(phone, code) {
  const otp = await Otp.findOne({ phone, usedAt: null, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 });
  if (!otp) throw new ApiError(400, 'OTP_EXPIRED', 'OTP expired or not requested. Please request a new one');
  if (otp.attempts >= settings.otpMaxAttempts) {
    throw new ApiError(429, 'OTP_TOO_MANY_ATTEMPTS', 'Too many wrong attempts. Please request a new OTP');
  }

  if (!safeEqual(otp.codeHash, hashFor(phone, code))) {
    otp.attempts += 1;
    await otp.save();
    throw new ApiError(400, 'OTP_INVALID', 'Incorrect OTP');
  }

  otp.usedAt = new Date();
  await otp.save();
}
