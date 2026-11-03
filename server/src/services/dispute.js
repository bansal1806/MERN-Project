import { Booking, Dispute } from '../models/index.js';
import { settings } from '../config/settings.js';
import { ApiError } from '../utils/ApiError.js';
import { HOUR } from '../utils/dates.js';
import { runInTransaction } from '../utils/transaction.js';
import { bookingRole } from './access.js';
import { transition } from './booking.js';

async function loadBookingFor(user, bookingId) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  const role = await bookingRole(user, booking);
  if (!role) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  return { booking, role };
}

export async function raiseDispute(user, { bookingId, reason, claimAmount, evidence, message }) {
  const { booking, role } = await loadBookingFor(user, bookingId);
  if (role === 'admin') throw new ApiError(403, 'FORBIDDEN', 'Only the customer or vendor can raise a dispute');
  if (!['delivered', 'in_use', 'returned'].includes(booking.status)) {
    throw new ApiError(409, 'CANNOT_DISPUTE', 'Disputes can be raised only after delivery');
  }
  const returnedAt = booking.handover?.returnedAt;
  if (booking.status === 'returned' && Date.now() - returnedAt > settings.disputeWindowHours * HOUR) {
    throw new ApiError(409, 'DISPUTE_WINDOW_CLOSED', `Disputes must be raised within ${settings.disputeWindowHours} hours of return`);
  }
  if (await Dispute.exists({ bookingId })) throw new ApiError(409, 'DISPUTE_EXISTS', 'A dispute already exists for this booking');

  return runInTransaction(async (session) => {
    const [dispute] = await Dispute.create(
      [
        {
          bookingId,
          raisedBy: user._id,
          raisedByRole: role,
          reason,
          claimAmount,
          evidence,
          responses: message ? [{ by: user._id, role, message, files: [] }] : [],
        },
      ],
      { session },
    );
    transition(booking, 'disputed', user._id, `Dispute raised: ${reason}`);
    await booking.save({ session });
    return dispute;
  });
}

export async function getDisputeFor(user, disputeId) {
  const dispute = await Dispute.findById(disputeId);
  if (!dispute) throw new ApiError(404, 'DISPUTE_NOT_FOUND', 'Dispute not found');
  const { role } = await loadBookingFor(user, dispute.bookingId);
  return { dispute, role };
}

export async function addResponse(user, disputeId, { message, files }) {
  const { dispute, role } = await getDisputeFor(user, disputeId);
  if (dispute.status !== 'open') throw new ApiError(409, 'DISPUTE_CLOSED', 'This dispute is already resolved');
  dispute.responses.push({ by: user._id, role, message, files });
  await dispute.save();
  return dispute;
}

export async function resolveDispute(admin, disputeId, { customerShare, vendorShare, note }) {
  return runInTransaction(async (session) => {
    const dispute = await Dispute.findById(disputeId).session(session);
    if (!dispute) throw new ApiError(404, 'DISPUTE_NOT_FOUND', 'Dispute not found');
    if (dispute.status !== 'open') throw new ApiError(409, 'DISPUTE_CLOSED', 'This dispute is already resolved');

    const booking = await Booking.findById(dispute.bookingId).session(session);
    const { deposit } = booking.amounts;
    if (customerShare + vendorShare !== deposit) {
      throw new ApiError(400, 'SPLIT_MISMATCH', `Shares must add up to the deposit of ₹${deposit / 100}`);
    }

    const now = new Date();
    dispute.decision = { customerShare, vendorShare, note, decidedBy: admin._id, at: now };
    dispute.status = 'resolved';
    await dispute.save({ session });

    transition(booking, 'completed', admin._id, `Dispute resolved: customer ₹${customerShare / 100}, vendor ₹${vendorShare / 100}`);
    booking.depositRefund = { amount: customerShare, refundedAt: now };
    booking.amounts.vendorPayout += vendorShare;
    booking.payoutAt = now;
    await booking.save({ session });

    return { dispute, booking };
  });
}
