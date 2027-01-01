/**
 * Security features added in Sprint 1:
 * security headers, rate limiting, safe logging and error responses.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startServer, stopServer, api } from './helpers';
import { logSafe } from '../src/utils/logSafe';

beforeAll(startServer);
afterAll(stopServer);

describe('Security headers', () => {
  it('SEC-01 Responses carry the security headers', async () => {
    const r = await api('GET', '/health');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(r.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('strict-transport-security')).toContain('max-age');
  });

  it('SEC-02 The server does not say it runs on Express', async () => {
    const r = await api('GET', '/health');
    expect(r.headers.get('x-powered-by')).toBeNull();
  });

  it('SEC-03 Unknown API address gives a JSON 404, not a stack trace', async () => {
    const r = await api('GET', '/does-not-exist');
    expect(r.status).toBe(404);
    expect(JSON.stringify(r.data)).not.toMatch(/at .*\.ts/);
  });

  it('SEC-04 Requests without a login token are refused', async () => {
    const r = await api('GET', '/profile');
    expect(r.status).toBe(401);
  });

  it('SEC-05 A forged login token is refused', async () => {
    const r = await api('GET', '/profile', 'not.a.real.token');
    expect(r.status).toBe(401);
  });
});

describe('Rate limiting', () => {
  it('SEC-06 Rate limit headers are sent', async () => {
    const r = await api('GET', '/health');
    expect(r.headers.get('ratelimit-limit')).toBe('1000');
  });

  it('SEC-07 After 10 failed logins the next attempt is blocked for 15 minutes', async () => {
    const wrong = { email: 'nobody@test.pk', password: 'wrong-password' };
    for (let i = 0; i < 10; i++) {
      const r = await api('POST', '/auth/login', undefined, wrong);
      expect(r.status).toBe(401);
    }
    const blocked = await api('POST', '/auth/login', undefined, wrong);
    expect(blocked.status).toBe(429);
    expect(blocked.data.error).toMatch(/15 minutes/);
  });
});

describe('Safe logging (log injection)', () => {
  it('SEC-08 Line breaks in user input are replaced before logging', () => {
    expect(logSafe('evil\nINFO fake entry\r\nx')).toBe('evil_INFO fake entry__x');
  });

  it('SEC-09 Numbers are logged as they are and empty values as blank', () => {
    expect(logSafe(42)).toBe('42');
    expect(logSafe(null)).toBe('');
    expect(logSafe(undefined)).toBe('');
  });
});
