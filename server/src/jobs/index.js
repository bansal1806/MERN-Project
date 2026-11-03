import { autoCancelStale, autoCompleteReturns } from '../services/booking.js';

const EVERY_TEN_MINUTES = 10 * 60 * 1000;

async function runOnce() {
  try {
    const cancelled = await autoCancelStale();
    const completed = await autoCompleteReturns();
    if (cancelled || completed) console.log(`Jobs: ${cancelled} auto-cancelled, ${completed} auto-completed`);
  } catch (err) {
    console.error('Background job failed:', err.message);
  }
}

export function startJobs() {
  runOnce();
  const timer = setInterval(runOnce, EVERY_TEN_MINUTES);
  timer.unref();
  return timer;
}
