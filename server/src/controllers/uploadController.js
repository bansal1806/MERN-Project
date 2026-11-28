import { Vendor, kycProblems } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';
import { PURPOSES } from '../middlewares/upload.js';
import { readLocalFile, signDirectUpload, signedUrlFor, storageMode, storeFile } from '../services/storage.js';

export const baseUrlOf = (req) => `${req.protocol}://${req.get('host')}`;

export async function upload(req, res) {
  const { folder, isPrivate } = req.uploadPurpose;
  const baseUrl = baseUrlOf(req);
  const files = [];
  for (const file of req.files) {
    const stored = await storeFile(file, { folder, isPrivate, baseUrl });
    files.push({ ...stored, name: file.originalname, mimetype: file.mimetype, size: file.size });
  }
  ok(res, { mode: storageMode(), files }, { status: 201 });
}

export function sign(req, res) {
  const purpose = PURPOSES[req.body.purpose];
  if (purpose.isPrivate) {
    throw new AppError(400, 'USE_SERVER_UPLOAD', 'KYC documents must be uploaded through POST /uploads?purpose=kyc');
  }
  ok(res, signDirectUpload(purpose.folder));
}

export function serveLocal(req, res) {
  const file = readLocalFile(req.params.id, req.query);
  res.set('Content-Type', file.mimetype);
  res.set('Cache-Control', file.isPrivate ? 'no-store' : 'public, max-age=86400');
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  res.send(file.buffer);
}

export async function vendorKyc(req, res) {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw new AppError(404, 'VENDOR_NOT_FOUND', 'Vendor not found');
  const baseUrl = baseUrlOf(req);
  ok(res, {
    vendorId: vendor.id,
    businessName: vendor.businessName,
    expiresInSeconds: 300,
    docs: vendor.kycDocs.map((d) => ({
      kind: d.kind,
      verified: d.verified,
      verifiedAt: d.verifiedAt,
      note: d.note,
      url: signedUrlFor(d.fileKey, baseUrl),
    })),
    missingForApproval: kycProblems(vendor),
  });
}
