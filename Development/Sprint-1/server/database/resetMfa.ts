/**
 * Turns MFA off for one account, e.g. when the phone with the authenticator app is lost.
 * Usage: npm run mfa:reset -- admin@psib.pk
 * The next login shows a new QR code to scan.
 */
import 'dotenv/config';
import pool from '../src/config/db';

async function resetMfa() {
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!email) {
    console.log('Please give the email, e.g. npm run mfa:reset -- admin@psib.pk');
    process.exit(1);
  }
  const result = await pool.query('UPDATE users SET mfa_secret = NULL, mfa_enabled = false WHERE email = $1', [email]);
  console.log(result.rowCount ? `MFA reset for ${email}` : `No account found for ${email}`);
  await pool.end();
}

resetMfa().catch((err) => {
  console.error(`MFA reset failed: ${(err as Error).message}`);
  process.exit(1);
});
