import cron from 'node-cron';
import { env } from '../config/env.js';
import {
  autoAcceptClaims,
  autoCancelStale,
  autoCompleteReturns,
  autoCompleteServices,
  defaultConditions,
  expireUnpaid,
  sendReminders,
} from '../services/booking.js';
import { expireQuotes } from '../services/quote.js';
import { expireFeatured } from '../services/admin.js';
import { refreshSettings } from '../services/settingsService.js';

export const JOBS = [
  { name: 'refresh-settings', run: async () => Object.keys(await refreshSettings()).length },
  { name: 'expire-unpaid-checkouts', run: expireUnpaid },
  { name: 'auto-cancel-unanswered', run: autoCancelStale },
  { name: 'default-return-condition', run: defaultConditions },
  { name: 'auto-accept-damage-claims', run: autoAcceptClaims },
  { name: 'release-payouts-after-return', run: autoCompleteReturns },
  { name: 'complete-services', run: autoCompleteServices },
  { name: 'booking-reminders', run: sendReminders },
  { name: 'expire-quotes', run: expireQuotes },
  { name: 'expire-featured-listings', run: expireFeatured },
];

export async function runJobsOnce(now = new Date()) {
  const results = {};
  for (const job of JOBS) {
    const started = Date.now();
    try {
      const count = await job.run(now);
      results[job.name] = count;
      console.log(`[cron] ${job.name}: ${count} updated in ${Date.now() - started} ms`);
    } catch (err) {
      results[job.name] = null;
      console.error(`[cron] ${job.name} failed: ${err.message}`);
    }
  }
  return results;
}

export function startJobs() {
  if (!cron.validate(env.JOBS_CRON)) throw new Error(`JOBS_CRON "${env.JOBS_CRON}" is not a valid cron expression`);
  console.log(
    `[cron] schedule "${env.JOBS_CRON}", vendor reply timeout ${env.VENDOR_REPLY_TIMEOUT_MIN} min, payout delay ${env.PAYOUT_DELAY_MIN} min`,
  );
  return cron.schedule(env.JOBS_CRON, () => runJobsOnce(), { name: 'booking-jobs', noOverlap: true });
}
