import { env } from './env.js';

export const DEFAULT_SETTINGS = {
  commissionRental: 0.12,
  commissionService: 0.08,
  repeatCommission: 0.08,
  repeatCustomerCreditRate: 0.05,
  convenienceRate: 0.02,
  convenienceMin: 2900,
  convenienceMax: 19900,
  protectionRate: 0.05,
  protectionMin: 9900,
  protectionCover: 500000,
  fulfilmentMargin: 0.1,
  gstRate: 0.18,
  gatewayFeeRate: 0.02,
  depositMin: 20000,
  serviceAdvanceRate: 0.3,
  vendorCancelCredit: 20000,
  disputeWindowHours: 48,
  deliveryReportHours: 2,
  strikesToSuspend: 3,
  strikeWindowDays: 90,
  reviewFlagRating: 3.5,
  reviewPauseRating: 3.0,
  reviewMinCount: 10,
  opsCheckFirstBookings: 5,
};

export const EDITABLE_SETTINGS = Object.keys(DEFAULT_SETTINGS);

export const settings = {
  ...DEFAULT_SETTINGS,
  bufferDays: 1,
  paymentTimeoutMin: env.PAYMENT_TIMEOUT_MIN,
  vendorReplyTimeoutMin: env.VENDOR_REPLY_TIMEOUT_MIN,
  payoutDelayMin: env.PAYOUT_DELAY_MIN,
  claimResponseMin: env.CLAIM_RESPONSE_MIN,
  conditionDeadlineMin: env.CONDITION_DEADLINE_MIN,
  minHandoverPhotos: 3,
  defaultRadiusKm: 15,
  loginWindowMin: 15,
  loginMaxFailures: 5,
};
