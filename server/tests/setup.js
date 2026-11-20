import { MongoMemoryReplSet } from 'mongodb-memory-server';

export async function startTestServer() {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  process.env.NODE_ENV = 'test';
  process.env.MONGO_URI = mongo.getUri('utsav-test');
  process.env.JWT_ACCESS_SECRET = 'test-secret-that-is-long-enough-for-zod-check';
  process.env.ADMIN_SIGNUP_CODE = 'test-admin-code';

  const mongoose = (await import('mongoose')).default;
  const { connectDB } = await import('../src/config/db.js');
  const { default: app } = await import('../src/app.js');
  const models = await import('../src/models/index.js');

  const originalLog = console.log;
  console.log = () => {};
  await connectDB();
  console.log = originalLog;
  await Promise.all(Object.values(models).filter((m) => m?.init).map((m) => m.init()));

  return {
    app,
    models,
    async stop() {
      await mongoose.disconnect();
      await mongo.stop();
    },
  };
}
