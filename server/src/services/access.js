import { Vendor } from '../models/index.js';

export async function bookingRole(user, booking) {
  if (booking.customerId.equals(user._id)) return 'customer';
  const vendor = await Vendor.findOne({ userId: user._id }).select('_id');
  if (vendor && booking.vendorId.equals(vendor._id)) return 'vendor';
  if (user.roles.includes('admin')) return 'admin';
  return null;
}

export const CONTACT_VISIBLE_STATUSES = ['confirmed', 'delivered', 'in_use', 'returned', 'completed', 'disputed'];
