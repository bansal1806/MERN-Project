import { z } from 'zod';
import { Listing, Vendor, VENDOR_TYPES, KYC_KINDS } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { ok } from '../utils/respond.js';
import { idParam, pointInput } from '../utils/validators.js';

const payoutInput = z.object({
  upiId: z.string().trim().regex(/^[\w.-]+@[\w]+$/, 'Invalid UPI id').optional(),
  bankLast4: z.string().regex(/^\d{4}$/, 'Give the last 4 digits only').optional(),
});

const applySchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  vendorType: z.array(z.enum(VENDOR_TYPES)).min(1),
  description: z.string().max(2000).optional(),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, 'Invalid GSTIN')
    .optional(),
  pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'Invalid PAN').optional(),
  address: z.string().trim().min(5).max(300),
  location: pointInput,
  serviceRadiusKm: z.number().min(1).max(100).optional(),
  kycDocs: z.array(z.object({ kind: z.enum(KYC_KINDS), fileKey: z.string().min(1) })).max(10).optional(),
  payout: payoutInput.optional(),
});

const updateSchema = z.object({
  description: z.string().max(2000).optional(),
  logoUrl: z.url().optional(),
  address: z.string().trim().min(5).max(300).optional(),
  location: pointInput.optional(),
  serviceRadiusKm: z.number().min(1).max(100).optional(),
  payout: payoutInput.optional(),
});

export async function apply(req, res) {
  const { pan, ...data } = applySchema.parse(req.body);
  const existing = await Vendor.findOne({ userId: req.user._id });
  if (existing && !['pending', 'rejected'].includes(existing.status)) {
    throw new ApiError(409, 'VENDOR_EXISTS', 'You are already a vendor');
  }

  const vendor = existing ?? new Vendor({ userId: req.user._id });
  Object.assign(vendor, data, { status: 'pending', statusReason: undefined });
  if (pan) vendor.panMasked = `XXXXXX${pan.slice(-4)}`;
  await vendor.save();
  ok(res, vendor, { status: existing ? 200 : 201 });
}

export async function getMyVendor(req, res) {
  const vendor = await Vendor.findOne({ userId: req.user._id });
  if (!vendor) throw new ApiError(404, 'VENDOR_NOT_FOUND', 'You have not applied as a vendor yet');
  ok(res, vendor);
}

export async function updateMyVendor(req, res) {
  const data = updateSchema.parse(req.body);
  const vendor = await Vendor.findOne({ userId: req.user._id });
  if (!vendor) throw new ApiError(404, 'VENDOR_NOT_FOUND', 'You have not applied as a vendor yet');
  if (data.payout) data.payout = { ...vendor.payout?.toObject?.(), ...data.payout };
  Object.assign(vendor, data);
  await vendor.save();
  ok(res, vendor);
}

export async function getPublicVendor(req, res) {
  const id = idParam(req);
  const vendor = await Vendor.findOne({ _id: id, status: 'approved' }).select(
    'businessName vendorType description logoUrl serviceRadiusKm ratingAvg ratingCount createdAt',
  );
  if (!vendor) throw new ApiError(404, 'VENDOR_NOT_FOUND', 'Vendor not found');
  const listings = await Listing.find({ vendorId: id, status: 'active' })
    .select('type title pricePerDay depositPerUnit priceFrom priceUnit images ratingAvg ratingCount categoryId')
    .sort({ createdAt: -1 });
  ok(res, { vendor, listings });
}
