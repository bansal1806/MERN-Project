import app from './app.js';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { startJobs } from './jobs/index.js';

try {
  await connectDB();
  startJobs();
  app.listen(env.PORT, () => {
    console.log(`API running on http://localhost:${env.PORT}/api/v1`);
  });
} catch (err) {
  console.error('Failed to start server:', err.message);
  process.exit(1);
}
