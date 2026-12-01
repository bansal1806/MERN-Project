import { Listing, Review, Vendor } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { applyChanges } from '../utils/changes.js';
import { ok } from '../utils/respond.js';

export async function apply(req, res) {
  const { pan, ...data } = req.body;
  const existing = await Vendor.findOne({ userId: req.user._id });
  if (existing && !['pending', 'rejected'].includes(existing.status)) {
    throw new AppError(409, 'VENDOR_EXISTS', 'You are already a vendor');
  }

  const vendor = existing ?? new Vendor({ userId: req.user._id });
  Object.assign(vendor, data, { gstin: data.gstin, status: 'pending', statusReason: undefined });
  if (pan) vendor.panMasked = `XXXXXX${pan.slice(-4)}`;
  await vendor.save();
  ok(res, vendor, { status: existing ? 200 : 201 });
}

async function findMine(userId) {
  const vendor = await Vendor.findOne({ userId });
  if (!vendor) throw new AppError(404, 'VENDOR_NOT_FOUND', 'You have not applied as a vendor yet');
  return vendor;
}

export async function getMyVendor(req, res) {
  ok(res, await findMine(req.user._id));
}

export async function updateMyVendor(req, res) {
  const vendor = await findMine(req.user._id);
  const { payout, ...data } = req.body;
  const canBePaid = () => Boolean(vendor.payout?.upiId || vendor.payout?.bankLast4);
  const couldBePaid = canBePaid();
  applyChanges(vendor, data);
  if (payout) applyChanges(vendor, payout, 'payout.');
  if (couldBePaid && !canBePaid()) {
    throw new AppError(400, 'PAYOUT_REQUIRED', 'Keep a UPI ID or bank account so that we can pay you');
  }
  await vendor.save();
  ok(res, vendor);
}

export async function getPublicVendor(req, res) {
  const { id } = req.params;
  const vendor = await Vendor.findOne({ _id: id, status: 'approved' }).select(
    'businessName vendorType description logoUrl serviceRadiusKm ratingAvg ratingCount createdAt',
  );
  if (!vendor) throw new AppError(404, 'VENDOR_NOT_FOUND', 'Vendor not found');
  const listings = await Listing.find({ vendorId: id, status: 'active' })
    .select('type title pricePerDay depositPerUnit priceFrom priceUnit images ratingAvg ratingCount categoryId')
    .sort({ createdAt: -1 });
  const reviews = await Review.find({ vendorId: id }).sort({ createdAt: -1 }).limit(10).populate('customerId', 'name');
  ok(res, {
    vendor,
    listings,
    reviews: reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      text: r.text,
      createdAt: r.createdAt,
      customer: r.customerId?.name?.split(' ')[0] ?? 'Customer',
    })),
  });
}
