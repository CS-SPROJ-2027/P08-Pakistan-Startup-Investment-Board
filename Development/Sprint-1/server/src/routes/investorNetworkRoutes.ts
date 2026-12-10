/**
 * Routes for the investor network (UC-003). Only Incubator Managers can use them.
 */
import express from 'express';
import {
  getInvestorOrgs,
  createInvestorOrg,
  getInvestorOrg,
  updateInvestorOrg,
  inviteAnalyst,
  resendInvitation,
  deactivateInvestorOrg,
} from '../controllers/investorNetworkController';
import { verifyToken, requireRole } from '../middleware/auth';

const router = express.Router();

router.use(verifyToken, requireRole('incubator'));

router.get('/', getInvestorOrgs);
router.post('/', createInvestorOrg);
router.get('/:id', getInvestorOrg);
router.put('/:id', updateInvestorOrg);
router.post('/:id/invitations', inviteAnalyst);
router.post('/:id/invitations/:invitationId/resend', resendInvitation);
router.post('/:id/deactivate', deactivateInvestorOrg);

export default router;
