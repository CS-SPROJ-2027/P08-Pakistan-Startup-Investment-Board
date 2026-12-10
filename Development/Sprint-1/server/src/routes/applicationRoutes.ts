/**
 * Routes for founders applying to programs (UC-007).
 */
import express from 'express';
import { getProgramsForFounder, applyToProgram, withdrawApplication } from '../controllers/applicationController';
import { verifyToken, requireRole } from '../middleware/auth';

const router = express.Router();

router.use(verifyToken, requireRole('founder'));

router.get('/', getProgramsForFounder);
router.post('/', applyToProgram);
router.post('/:id/withdraw', withdrawApplication);

export default router;
