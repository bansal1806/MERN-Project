import mongoose from 'mongoose';
import { z } from 'zod';
import { connectDB } from '../src/config/db.js';
import { createAdminAccount } from '../src/services/accounts.js';
import { emailSchema } from '../src/utils/validators.js';

const [emailArg, ...nameParts] = process.argv.slice(2);
const input = z
  .object({ email: emailSchema, name: z.string().trim().min(1).max(80) })
  .safeParse({ email: emailArg, name: nameParts.join(' ') });

if (!input.success) {
  console.error('Usage: npm run create-admin -- email@example.com "Full Name"');
  process.exit(1);
}

try {
  await connectDB();
  const { email, password } = await createAdminAccount(input.data);
  console.log(`\nAdmin account created in the "${mongoose.connection.name}" database`);
  console.log(`  Email:              ${email}`);
  console.log(`  Temporary password: ${password}`);
  console.log('Share these personally. The password is shown only once and must be changed at first login.');
} catch (err) {
  console.error(`Could not create the admin: ${err.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
