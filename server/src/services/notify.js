import { Notification, User, Vendor } from '../models/index.js';
import { domainEvents } from '../utils/events.js';
import { emitToRoom, emitToUser } from '../sockets/index.js';
import { sendMail } from './mailer.js';

const rupees = (paise) => `₹${(paise / 100).toLocaleString('en-IN')}`;

export async function notify(userId, { type, title, body, link, data }) {
  if (!userId) return null;
  const notification = await Notification.create({ userId, type, title, body, link, data });
  emitToUser(userId, 'notification:new', notification.toJSON());
  return notification;
}

export async function notifyAdmins(message) {
  const admins = await User.find({ role: 'admin' }).select('_id');
  await Promise.all(admins.map((a) => notify(a._id, message)));
}

const CUSTOMER_TEXT = {
  awaiting_payment: null,
  pending_vendor: (b) => ['Payment received', `${b.bookingNo} is waiting for the vendor to accept.`],
  confirmed: (b) => ['Booking confirmed', `${b.bookingNo} is confirmed by the vendor.`],
  delivered: (b) => ['Delivered', `${b.bookingNo} was delivered. Please check the photos and confirm.`],
  returned: (b) => ['Picked up', `${b.bookingNo} was picked up.`],
  completed: (b) => [
    'Booking completed',
    `${b.bookingNo} is complete. Deposit refund: ${rupees(b.depositRefund?.amount ?? 0)}.`,
  ],
  disputed: (b) => ['Dispute opened', `${b.bookingNo} is under review by our team.`],
  cancelled: (b) => [
    'Booking cancelled',
    `${b.bookingNo} was cancelled. Refund: ${rupees(b.cancellation?.refundAmount ?? 0)}.`,
  ],
};

const VENDOR_TEXT = {
  pending_vendor: (b) => ['New booking request', `${b.bookingNo} needs your answer within 6 hours.`],
  confirmed: (b) =>
    b.source === 'quote' ? ['Quote booking confirmed', `${b.bookingNo} is paid and confirmed.`] : null,
  in_use: (b) => ['Customer confirmed', `The customer confirmed ${b.bookingNo}.`],
  disputed: (b) => ['Dispute opened', `${b.bookingNo} is under review by our team.`],
  completed: (b) => ['Booking completed', `${b.bookingNo} is complete. Your payout will be released soon.`],
  cancelled: (b) => ['Booking cancelled', `${b.bookingNo} was cancelled.`],
};

async function partiesOf(booking) {
  const [customer, vendor] = await Promise.all([
    User.findById(booking.customerId).select('email name'),
    Vendor.findById(booking.vendorId).select('userId businessName').populate('userId', 'email'),
  ]);
  return { customer, vendor, vendorUserId: vendor?.userId?._id };
}

async function onBookingStatus(booking) {
  const { customer, vendor, vendorUserId } = await partiesOf(booking);
  const payload = { bookingId: booking.id, bookingNo: booking.bookingNo, status: booking.status, at: new Date() };
  emitToRoom(`thread:${booking.id}`, 'booking:status', payload);
  emitToUser(booking.customerId, 'booking:status', payload);
  if (vendorUserId) emitToUser(vendorUserId, 'booking:status', payload);

  const link = `/bookings/${booking.id}`;
  const forCustomer = CUSTOMER_TEXT[booking.status]?.(booking);
  if (forCustomer) {
    await notify(booking.customerId, {
      type: 'booking',
      title: forCustomer[0],
      body: forCustomer[1],
      link,
      data: payload,
    });
    if (['confirmed', 'completed', 'cancelled'].includes(booking.status)) {
      await sendMail({ to: customer?.email, subject: `${forCustomer[0]}: ${booking.bookingNo}`, text: forCustomer[1] });
    }
  }
  const forVendor = VENDOR_TEXT[booking.status]?.(booking);
  if (forVendor && vendorUserId) {
    await notify(vendorUserId, {
      type: 'booking',
      title: forVendor[0],
      body: forVendor[1],
      link: `/vendor${link}`,
      data: payload,
    });
    if (booking.status === 'pending_vendor') {
      await sendMail({ to: vendor.userId.email, subject: `${forVendor[0]}: ${booking.bookingNo}`, text: forVendor[1] });
    }
  }
  if (booking.status === 'disputed') {
    await notifyAdmins({
      type: 'dispute',
      title: 'New dispute',
      body: `${booking.bookingNo} needs a decision.`,
      link: '/admin/disputes',
    });
  }
}

async function onClaim(booking) {
  await notify(booking.customerId, {
    type: 'claim',
    title: 'Damage reported',
    body: `The vendor claimed ${rupees(booking.damageClaim.amount)} for damage on ${booking.bookingNo}. Accept or dispute within 48 hours.`,
    link: `/bookings/${booking.id}`,
    data: { bookingId: booking.id, amount: booking.damageClaim.amount },
  });
}

async function onReminder({ booking, kind }) {
  const { vendorUserId } = await partiesOf(booking);
  const text =
    kind === 'delivery'
      ? `${booking.bookingNo} is due for delivery within 24 hours.`
      : `${booking.bookingNo} is due for pickup within 24 hours.`;
  const title = kind === 'delivery' ? 'Delivery tomorrow' : 'Pickup tomorrow';
  await notify(booking.customerId, { type: 'reminder', title, body: text, link: `/bookings/${booking.id}` });
  if (vendorUserId)
    await notify(vendorUserId, { type: 'reminder', title, body: text, link: `/vendor/bookings/${booking.id}` });
}

function safely(handler) {
  return (payload) => handler(payload).catch((err) => console.error(`[notify] ${err.message}`));
}

let started = false;
export function startNotifications() {
  if (started) return;
  started = true;
  domainEvents.on('booking:status', safely(onBookingStatus));
  domainEvents.on('booking:claim', safely(onClaim));
  domainEvents.on('booking:reminder', safely(onReminder));
}
