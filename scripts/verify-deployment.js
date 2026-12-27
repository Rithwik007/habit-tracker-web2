/**
 * Quick check of a deployed API.
 *   npm run verify:deploy -- https://your-api.onrender.com
 * Reads CRON_SECRET from the environment or .env. Never write it in this file.
 */
import dotenv from 'dotenv';

dotenv.config({ quiet: true });
const base = process.argv[2]?.replace(/\/$/, '');
const secret = process.env.CRON_SECRET;
if (!base) {
  console.error('Usage: npm run verify:deploy -- <API URL>');
  process.exit(1);
}

let failed = 0;
async function check(name, path, expected, headers = {}) {
  try {
    const { status } = await fetch(base + path, { headers, signal: AbortSignal.timeout(90_000) });
    const ok = status === expected;
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} (${status}${ok ? '' : `, expected ${expected}`})`);
  } catch (err) {
    failed++;
    console.log(`FAIL  ${name} (${err.message})`);
  }
}

await check('Server is up', '/api/ping', 200);
await check('Database is reachable', '/api/health', 200);
await check('Habits need sign-in', '/api/habits/someone', 401);
await check('Notes need sign-in', '/api/notes/someone', 401);
await check('Admin needs sign-in', '/api/admin/users', 401);
await check('Reminder job rejects strangers', '/api/cron-notify', 401);
if (secret) await check('Reminder job accepts the secret', '/api/cron-notify', 200, { 'x-cron-secret': secret });
else console.log('SKIP  Reminder job with secret (CRON_SECRET is not set)');

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exitCode = failed ? 1 : 0;
