import http from 'node:http';
import app from './app.js';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { startJobs } from './jobs/index.js';
import { initSockets } from './sockets/index.js';
import { refreshSettings } from './services/settingsService.js';

try {
  await connectDB();
  await refreshSettings();
  const server = http.createServer(app);
  initSockets(server);
  startJobs();
  server.listen(env.PORT, () => {
    console.log(`API running on http://localhost:${env.PORT}/api/v1  (docs: /api-docs)`);
  });
} catch (err) {
  console.error('Failed to start server:', err.message);
  process.exit(1);
}
