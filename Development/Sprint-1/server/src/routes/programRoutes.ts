/**
 * Routes for incubation programs (UC-002) and their applications (UC-007).
 * Only Incubator Managers can use them.
 */
import express from 'express';
import { getPrograms, autosaveProgram, saveProgram, openApplications } from '../controllers/programController';
import { getProgramApplications, decideApplication } from '../controllers/applicationController';
import { verifyToken, requireRole } from '../middleware/auth';

const router = express.Router();

router.use(verifyToken, requireRole('incubator'));

router.get('/', getPrograms);
router.put('/draft', autosaveProgram);
router.post('/draft/save', saveProgram);
router.post('/:id/open', openApplications);
router.get('/:id/applications', getProgramApplications);
router.post('/:id/applications/:applicationId/decision', decideApplication);

export default router;
