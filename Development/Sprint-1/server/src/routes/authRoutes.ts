/**
 * Routes for registration, login and the current user (UC-001).
 */
import express from 'express';
import { register, login, getMe, verifyMfa } from '../controllers/authController';
import { verifyToken } from '../middleware/auth';
import { loginLimiter, registerLimiter } from '../middleware/rateLimiter';

const router = express.Router();

router.post('/register', registerLimiter, register);
router.post('/login', loginLimiter, login);
router.post('/mfa', loginLimiter, verifyMfa);
router.get('/me', verifyToken, getMe);

export default router;
