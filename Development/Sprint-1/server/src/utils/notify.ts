/**
 * In-app notifications (UC-007). Used in place of email for now.
 */
import pool from '../config/db';

// One notification for one user
export async function notifyUser(userId: number, message: string, link: string) {
  await pool.query('INSERT INTO notifications (user_id, message, link) VALUES ($1, $2, $3)', [
    userId,
    message.slice(0, 300),
    link,
  ]);
}

// The same notification for every approved user of an organisation with this role
export async function notifyOrganisation(organisation: string, role: string, message: string, link: string) {
  const users = await pool.query(
    `SELECT id FROM users WHERE organisation = $1 AND role = $2 AND status = 'approved'`,
    [organisation, role]
  );
  for (const user of users.rows) {
    await notifyUser(user.id, message, link);
  }
}
