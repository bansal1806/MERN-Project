import multer from 'multer';
import { AppError } from '../utils/AppError.js';

export const MAX_FILE_MB = 5;
export const MAX_FILES = 8;

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PDF_TYPE = 'application/pdf';

export const PURPOSES = {
  listing: { folder: 'listings', isPrivate: false, allowPdf: false },
  handover: { folder: 'handover', isPrivate: false, allowPdf: false },
  dispute: { folder: 'disputes', isPrivate: false, allowPdf: false },
  avatar: { folder: 'avatars', isPrivate: false, allowPdf: false },
  kyc: { folder: 'kyc', isPrivate: true, allowPdf: true },
};

function sniff(buffer) {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buffer.toString('ascii', 0, 5) === '%PDF-') return PDF_TYPE;
  return null;
}

const typeMessage = (allowPdf) =>
  allowPdf ? 'Only JPG, PNG, WEBP images or PDF documents are allowed' : 'Only JPG, PNG or WEBP images are allowed';

const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: MAX_FILES },
});

export function acceptFiles(req, res, next) {
  const purpose = PURPOSES[req.query.purpose ?? 'listing'];
  if (!purpose)
    return next(new AppError(400, 'VALIDATION_ERROR', `purpose must be one of: ${Object.keys(PURPOSES).join(', ')}`));

  parser.array('files', MAX_FILES)(req, res, (err) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError(400, 'FILE_TOO_LARGE', `Each file must be ${MAX_FILE_MB} MB or smaller`));
    }
    if (err?.code === 'LIMIT_FILE_COUNT' || err?.code === 'LIMIT_UNEXPECTED_FILE') {
      return next(new AppError(400, 'TOO_MANY_FILES', `Upload up to ${MAX_FILES} files in the "files" field`));
    }
    if (err) return next(err);
    if (!req.files?.length) return next(new AppError(400, 'NO_FILES', 'Attach at least one file in the "files" field'));

    const allowed = purpose.allowPdf ? [...IMAGE_TYPES, PDF_TYPE] : IMAGE_TYPES;
    for (const file of req.files) {
      const actual = sniff(file.buffer);
      if (!actual || !allowed.includes(actual) || !allowed.includes(file.mimetype)) {
        return next(new AppError(400, 'FILE_TYPE', `${file.originalname}: ${typeMessage(purpose.allowPdf)}`));
      }
      file.mimetype = actual;
    }
    req.uploadPurpose = purpose;
    next();
  });
}

acceptFiles.multipart = true;
