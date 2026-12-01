import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';
import { isProd } from '../config/env.js';

export function notFound(req, res, next) {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));
}

function normalize(err) {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) {
    const first = err.issues[0];
    const path = first.path.join('.');
    const apiError = new AppError(400, 'VALIDATION_ERROR', path ? `${path}: ${first.message}` : first.message);
    apiError.details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    return apiError;
  }
  if (err instanceof mongoose.Error.VersionError || err instanceof mongoose.Error.DocumentNotFoundError) {
    return new AppError(409, 'CONFLICT', 'This was changed at the same time somewhere else. Please try again.');
  }
  if (err instanceof mongoose.Error.CastError) return new AppError(400, 'INVALID_ID', `Invalid ${err.path}`);
  if (err instanceof mongoose.Error.ValidationError) {
    return new AppError(400, 'VALIDATION_ERROR', Object.values(err.errors)[0].message);
  }
  if (err?.code === 11000) {
    const fields = Object.keys(err.keyValue || {}).join(', ') || 'Value';
    return new AppError(409, 'DUPLICATE', `${fields} already exists`);
  }
  if (err?.type === 'entity.parse.failed') return new AppError(400, 'INVALID_JSON', 'Request body is not valid JSON');
  return null;
}

export function errorHandler(err, req, res, next) {
  const known = normalize(err);
  if (!known) console.error(err);

  const statusCode = known?.statusCode ?? 500;
  const error = {
    code: known?.code ?? 'INTERNAL_ERROR',
    message: known ? known.message : isProd ? 'Something went wrong' : err.message,
  };
  if (known?.details) error.details = known.details;

  res.status(statusCode).json({ success: false, message: error.message, error });
}
