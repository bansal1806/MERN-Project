import { settings } from '../config/settings.js';
import { HOUR } from '../utils/dates.js';

export function computeCancellation({ booking, by, now = new Date() }) {
  const { amounts } = booking;
  const paidFees = amounts.total - amounts.deposit;

  if (by === 'system' || by === 'admin' || booking.status === 'pending_vendor') {
    return { refundAmount: amounts.total, vendorAmount: 0, creditAmount: 0 };
  }
  if (by === 'vendor') {
    return { refundAmount: amounts.total, vendorAmount: 0, creditAmount: settings.vendorCancelCredit };
  }

  const hoursLeft = (new Date(booking.startDate) - now) / HOUR;
  let refundFees;
  let vendorAmount;

  if (hoursLeft >= 7 * 24) {
    refundFees = paidFees - amounts.convenienceFee;
    vendorAmount = 0;
  } else if (hoursLeft >= 48) {
    refundFees = Math.round(paidFees * 0.75);
    vendorAmount = Math.round(amounts.rent * 0.2);
  } else {
    refundFees = Math.round(paidFees * 0.25);
    vendorAmount = Math.round(amounts.rent * 0.65);
  }

  return { refundAmount: refundFees + amounts.deposit, vendorAmount, creditAmount: 0 };
}
