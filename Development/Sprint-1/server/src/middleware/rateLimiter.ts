/**
 * Rate limiting middleware.
 * Stops one address from sending too many requests in a short time.
 * Counts are kept in memory, so they reset if the server restarts (fine for one server).
 */
import { rateLimit } from 'express-rate-limit';

const FIFTEEN_MINUTES = 15 * 60 * 1000;

// All requests: high enough that normal use never reaches it
export const generalLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again in 15 minutes' },
});

// Login and MFA: only failed attempts count, so guessing passwords is blocked
export const loginLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many failed login attempts. Please try again in 15 minutes' },
});

// Registration: stops scripts from creating many accounts
export const registerLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many registrations. Please try again in 15 minutes' },
});
