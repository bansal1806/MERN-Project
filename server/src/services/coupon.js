import { Coupon } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { endOfDay } from '../utils/dates.js';

function invalid(message) {
  return new AppError(400, 'COUPON_INVALID', message);
}

export async function evaluateCoupon(code, userId, orderValue, now = new Date()) {
  const coupon = await Coupon.findOne({ code: code.trim().toUpperCase() });
  if (!coupon || !coupon.isActive) throw invalid('This coupon code is not valid');
  if (coupon.validFrom && now < coupon.validFrom) throw invalid('This coupon is not active yet');
  if (coupon.validTo && now > endOfDay(coupon.validTo)) throw invalid('This coupon has expired');
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) throw invalid('This coupon has been fully used');
  const usedByMe = coupon.usedBy.filter((u) => u.userId.equals(userId)).length;
  if (usedByMe >= coupon.perUserLimit) throw invalid('You have already used this coupon');
  if (orderValue < coupon.minOrder) throw invalid(`This coupon needs an order of at least ₹${coupon.minOrder / 100}`);

  let discount = coupon.type === 'percent' ? Math.round((orderValue * coupon.value) / 100) : coupon.value;
  if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
  return { coupon, discount: Math.min(discount, orderValue) };
}

export async function redeemCoupon(coupon, userId, session) {
  const filter = { _id: coupon._id, isActive: true };
  if (coupon.usageLimit) filter.usedCount = { $lt: coupon.usageLimit };
  const updated = await Coupon.findOneAndUpdate(
    filter,
    { $inc: { usedCount: 1 }, $push: { usedBy: { userId, at: new Date() } } },
    { session, returnDocument: 'after' },
  );
  if (!updated) throw invalid('This coupon has been fully used');
  return updated;
}

export function splitAcross(groups, amount, capOf) {
  const caps = groups.map(capOf);
  const totalCap = caps.reduce((a, b) => a + b, 0);
  if (amount <= 0 || totalCap <= 0) return groups.map(() => 0);
  const applied = Math.min(amount, totalCap);
  const shares = caps.map((cap) => Math.floor((applied * cap) / totalCap));
  let remainder = applied - shares.reduce((a, b) => a + b, 0);
  for (let i = 0; remainder > 0 && i < shares.length; i += 1) {
    const room = caps[i] - shares[i];
    const add = Math.min(room, remainder);
    shares[i] += add;
    remainder -= add;
  }
  return shares;
}
