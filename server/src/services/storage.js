import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { hmac } from './gateway.js';
import { randomId, safeEqual } from '../utils/crypto.js';

const LOCAL_SECRET = env.JWT_ACCESS_SECRET;
const SIGNED_URL_SECONDS = 300;
const localFiles = new Map();

const useCloudinary = Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
if (useCloudinary) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export const storageMode = () => (useCloudinary ? 'cloudinary' : 'local');

function cloudinaryUpload(buffer, { folder, isPrivate, isPdf }) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, type: isPrivate ? 'authenticated' : 'upload', resource_type: isPdf ? 'raw' : 'image' },
      (err, result) => (err ? reject(err) : resolve(result)),
    );
    stream.end(buffer);
  });
}

export async function storeFile(file, { folder, isPrivate, baseUrl }) {
  const isPdf = file.mimetype === 'application/pdf';
  if (useCloudinary) {
    const result = await cloudinaryUpload(file.buffer, { folder: `utsav/${folder}`, isPrivate, isPdf });
    const resourceType = result.resource_type;
    const format = result.format ?? (isPdf ? 'pdf' : 'jpg');
    return isPrivate
      ? { fileKey: `cld:${resourceType}:${format}:${result.public_id}` }
      : { url: result.secure_url, publicId: result.public_id };
  }

  const id = `${folder}_${randomId(12)}`;
  localFiles.set(id, { buffer: file.buffer, mimetype: file.mimetype, isPrivate });
  return isPrivate ? { fileKey: `local:${id}` } : { url: `${baseUrl}/api/v1/uploads/local/${id}`, publicId: id };
}

export function signedUrlFor(fileKey, baseUrl) {
  const expiresAt = Math.floor(Date.now() / 1000) + SIGNED_URL_SECONDS;
  if (fileKey.startsWith('cld:')) {
    const [, resourceType, format, ...rest] = fileKey.split(':');
    return cloudinary.utils.private_download_url(rest.join(':'), format, {
      type: 'authenticated',
      resource_type: resourceType,
      expires_at: expiresAt,
    });
  }
  if (fileKey.startsWith('local:')) {
    const id = fileKey.slice(6);
    return `${baseUrl}/api/v1/uploads/local/${id}?expires=${expiresAt}&sig=${hmac(`${id}:${expiresAt}`, LOCAL_SECRET)}`;
  }
  return null;
}

export function readLocalFile(id, { expires, sig } = {}) {
  const file = localFiles.get(id);
  if (!file) throw new AppError(404, 'FILE_NOT_FOUND', 'File not found');
  if (file.isPrivate) {
    const valid =
      expires &&
      sig &&
      Number(expires) * 1000 > Date.now() &&
      safeEqual(hmac(`${id}:${expires}`, LOCAL_SECRET), String(sig));
    if (!valid) throw new AppError(403, 'LINK_EXPIRED', 'This private link is invalid or has expired');
  }
  return file;
}

export function signDirectUpload(folder) {
  if (!useCloudinary) return { mode: 'local', uploadUrl: '/api/v1/uploads' };
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { timestamp, folder: `utsav/${folder}` };
  return {
    mode: 'cloudinary',
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    ...params,
    signature: cloudinary.utils.api_sign_request(params, env.CLOUDINARY_API_SECRET),
  };
}
