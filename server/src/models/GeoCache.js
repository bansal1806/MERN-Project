import mongoose from 'mongoose';

const geoCacheSchema = new mongoose.Schema({
  query: { type: String, required: true, unique: true },
  results: { type: mongoose.Schema.Types.Mixed, default: [] },
  createdAt: { type: Date, default: Date.now, expires: 30 * 24 * 3600 },
});

export const GeoCache = mongoose.model('GeoCache', geoCacheSchema, 'geo_cache');
