import mongoose from 'mongoose';
import { env, isProd } from './env.js';

export async function connectDB() {
  await mongoose.connect(env.MONGODB_URI);
  if (!isProd) await mongoose.syncIndexes();
  console.log(`MongoDB connected: ${mongoose.connection.host}`);
}
