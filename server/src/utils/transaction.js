import mongoose from 'mongoose';
import { domainEvents } from './events.js';

export async function runInTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      session.pendingEvents = [];
      result = await work(session);
    });
    for (const [event, payload] of session.pendingEvents ?? []) domainEvents.emit(event, payload);
    return result;
  } finally {
    await session.endSession();
  }
}
