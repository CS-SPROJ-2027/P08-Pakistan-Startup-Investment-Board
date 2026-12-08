/**
 * Routes for the administrator: review registrations (UC-001)
 * see quarantined files (UC-005), review disputed ratings (UC-006)
 * and review the audit log (UC-022). All routes require an admin login,
 * except that a change to the audit log is refused (and logged) for every role.
 */
import express from 'express';
import { getUsers, reviewUser } from '../controllers/adminController';
import { getQuarantinedFiles } from '../controllers/documentController';
import { getDisputes, reviewDispute } from '../controllers/readinessController';
import { searchAuditLog, getAuditEntry, exportAuditLog, refuseAuditChange } from '../controllers/auditController';
import { verifyToken, requireRole, requireMfa } from '../middleware/auth';

const router = express.Router();

router.use(verifyToken);

// E2: no role can edit or delete an audit entry
router.put('/audit/:id?', refuseAuditChange);
router.patch('/audit/:id?', refuseAuditChange);
router.delete('/audit/:id?', refuseAuditChange);

router.use(requireRole('admin'), requireMfa);

router.get('/users', getUsers);
router.post('/users/:id/review', reviewUser);
router.get('/quarantine', getQuarantinedFiles);
router.get('/disputes', getDisputes);
router.post('/disputes/:id/review', reviewDispute);
router.get('/audit', searchAuditLog);
router.get('/audit/export', exportAuditLog);
router.get('/audit/:id', getAuditEntry);

export default router;
