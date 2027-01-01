/**
 * Settings used only when the tests run.
 * The tests use their own database (psib_test), which is emptied before every run.
 * Never point TEST_DATABASE_URL at the real database.
 */
export const testEnv = {
  DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/psib_test',
  DATABASE_SSL: 'false',
  JWT_SECRET: 'test-secret-only-used-by-the-tests',
  JWT_EXPIRES_IN: '1h',
  ADMIN_MFA: 'on',
  // nothing runs on port 1, so the memo always uses the rule-based summary
  OLLAMA_URL: 'http://127.0.0.1:1',
  LOG_LEVEL: 'error',
};

export const ADMIN_EMAIL = 'admin@test.pk';
export const ADMIN_PASSWORD = 'Admin1234';
