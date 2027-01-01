/**
 * Runs once before all tests.
 * Empties the test database, creates the tables from schema.sql
 * and adds the admin account.
 */
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { Client } from 'pg';
import { testEnv, ADMIN_EMAIL, ADMIN_PASSWORD } from './testEnv';

export default async function setup() {
  const db = new Client({ connectionString: testEnv.DATABASE_URL });
  await db.connect();
  try {
    await db.query('DROP SCHEMA IF EXISTS public CASCADE');
    await db.query('CREATE SCHEMA public');
    const schema = fs.readFileSync(path.join(process.cwd(), 'database', 'schema.sql'), 'utf8');
    await db.query(schema);
    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    await db.query(
      `INSERT INTO users (full_name, email, password_hash, role, status)
       VALUES ('Platform Administrator', $1, $2, 'admin', 'approved')`,
      [ADMIN_EMAIL, passwordHash]
    );
  } finally {
    await db.end();
  }
}
