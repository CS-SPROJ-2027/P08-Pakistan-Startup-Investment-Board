/**
 * UC-003: Manage Investor Network.
 * The Incubator Manager adds investor organisations with their preferences,
 * invites analysts by organisation email, and can edit or deactivate an organisation.
 * Email is not set up yet, so the manager gets the invitation link to send.
 */
import { Request, Response, NextFunction } from 'express';
import pool from '../config/db';
import logger from '../config/logger';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';
import { logAction } from '../utils/auditLog';
import { SECTORS, STAGES } from '../utils/profileRules';
import {
  ORG_TYPES,
  INVITE_DAYS,
  cleanInvestorOrg,
  validateInvestorOrg,
  emailDomain,
  isOrganisationEmail,
  createInviteToken,
  hashToken,
} from '../utils/investorRules';

// Organisation fields plus its status: Inactive (deactivated), Active (has an approved analyst),
// Invited (open invitation, or an analyst waiting for approval) or New
const ORG_SQL = `
  SELECT o.*,
    (SELECT COUNT(*) FROM users u WHERE LOWER(u.organisation) = LOWER(o.name) AND u.role = 'investor' AND u.status = 'approved') AS analysts,
    (SELECT COUNT(*) FROM users u WHERE LOWER(u.organisation) = LOWER(o.name) AND u.role = 'investor' AND u.status = 'pending') AS waiting,
    (SELECT COUNT(*) FROM invitations i WHERE i.investor_org_id = o.id AND i.status = 'pending' AND i.expires_at > NOW()) AS open_invites
  FROM investor_orgs o`;

function rowToOrg(row: any) {
  const analysts = Number(row.analysts);
  let status = 'New';
  if (row.deactivated_at) status = 'Inactive';
  else if (analysts > 0) status = 'Active';
  else if (Number(row.open_invites) > 0 || Number(row.waiting) > 0) status = 'Invited';

  return {
    id: row.id,
    name: row.name,
    orgType: row.org_type,
    contactName: row.contact_name,
    contactEmail: row.contact_email,
    sectors: row.sectors,
    stages: row.stages,
    ticketMin: row.ticket_min_pkr,
    ticketMax: row.ticket_max_pkr,
    addedBy: row.added_by_org,
    status,
    analysts,
  };
}

function toId(value: unknown, name: string) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, `Invalid ${name} id`);
  }
  return id;
}

async function getOrganisation(userId: number) {
  const result = await pool.query('SELECT organisation FROM users WHERE id = $1', [userId]);
  return result.rows[0].organisation as string;
}

// An organisation that the manager's incubator added (only they can change it)
async function getOwnOrg(userId: number, orgId: number) {
  const organisation = await getOrganisation(userId);
  const result = await pool.query(`${ORG_SQL} WHERE o.id = $1 AND o.added_by_org = $2`, [orgId, organisation]);
  if (result.rows.length === 0) {
    throw new AppError(404, 'Investor organisation not found');
  }
  return result.rows[0];
}

// The invitation link the manager sends to the analyst
function inviteLink(token: string) {
  return `/register?invite=${token}`;
}

// Lists the investor organisations added by the manager's incubator
export async function getInvestorOrgs(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const organisation = await getOrganisation(req.user!.id);
    const result = await pool.query(`${ORG_SQL} WHERE o.added_by_org = $1 ORDER BY o.name`, [organisation]);
    res.json({ organisations: result.rows.map(rowToOrg), orgTypes: ORG_TYPES, sectors: SECTORS, stages: STAGES });
  } catch (err) {
    next(err);
  }
}

// Steps 1-2: adds an organisation. E1: a name that already exists shows that record instead
export async function createInvestorOrg(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const org = cleanInvestorOrg(req.body);
    const fieldErrors = validateInvestorOrg(org);
    if (Object.keys(fieldErrors).length > 0) {
      throw new AppError(400, 'Please fix the highlighted fields', { fieldErrors });
    }

    const existing = await pool.query(`${ORG_SQL} WHERE LOWER(o.name) = LOWER($1)`, [org.name]);
    if (existing.rows.length > 0) {
      throw new AppError(409, `"${existing.rows[0].name}" is already in the investor network`, {
        existing: rowToOrg(existing.rows[0]),
      });
    }

    const organisation = await getOrganisation(req.user!.id);
    const created = await pool.query(
      `INSERT INTO investor_orgs (name, org_type, contact_name, contact_email, sectors, stages,
         ticket_min_pkr, ticket_max_pkr, added_by_org, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [
        org.name,
        org.orgType,
        org.contactName,
        org.contactEmail,
        JSON.stringify(org.sectors),
        JSON.stringify(org.stages),
        org.ticketMin,
        org.ticketMax,
        organisation,
        req.user!.id,
      ]
    );

    await logAction(req.user!.id, 'investor_org_created', null, `Investor organisation "${org.name}" added by ${organisation}`);
    res.status(201).json({ message: `"${org.name}" added`, id: created.rows[0].id });
  } catch (err) {
    next(err);
  }
}

// One organisation with its analysts and invitations
export async function getInvestorOrg(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const row = await getOwnOrg(req.user!.id, toId(req.params.id, 'organisation'));

    const analysts = await pool.query(
      `SELECT full_name, email, status, created_at FROM users
       WHERE LOWER(organisation) = LOWER($1) AND role = 'investor' ORDER BY full_name`,
      [row.name]
    );
    const invitations = await pool.query(
      `SELECT id, email, created_at, expires_at,
              CASE WHEN status = 'pending' AND expires_at < NOW() THEN 'expired' ELSE status END AS status
       FROM invitations WHERE investor_org_id = $1 ORDER BY created_at DESC`,
      [row.id]
    );

    res.json({ organisation: rowToOrg(row), analysts: analysts.rows, invitations: invitations.rows });
  } catch (err) {
    next(err);
  }
}

// A1: edits an organisation's details and preferences
export async function updateInvestorOrg(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const row = await getOwnOrg(req.user!.id, toId(req.params.id, 'organisation'));
    if (row.deactivated_at) {
      throw new AppError(409, 'This organisation is deactivated');
    }

    const org = cleanInvestorOrg(req.body);
    const fieldErrors = validateInvestorOrg(org);
    if (Object.keys(fieldErrors).length > 0) {
      throw new AppError(400, 'Please fix the highlighted fields', { fieldErrors });
    }

    // the name links the analysts, so it cannot be changed here
    await pool.query(
      `UPDATE investor_orgs SET org_type = $1, contact_name = $2, contact_email = $3, sectors = $4, stages = $5,
         ticket_min_pkr = $6, ticket_max_pkr = $7, updated_at = NOW()
       WHERE id = $8`,
      [org.orgType, org.contactName, org.contactEmail, JSON.stringify(org.sectors), JSON.stringify(org.stages), org.ticketMin, org.ticketMax, row.id]
    );

    await logAction(req.user!.id, 'investor_org_updated', null, `Investor organisation "${row.name}" updated`);
    res.json({ message: `"${row.name}" updated` });
  } catch (err) {
    next(err);
  }
}

// Step 3: invites an analyst. The email must be on the same domain as the contact's email
export async function inviteAnalyst(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const row = await getOwnOrg(req.user!.id, toId(req.params.id, 'organisation'));
    if (row.deactivated_at) {
      throw new AppError(409, 'This organisation is deactivated');
    }

    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isOrganisationEmail(email) || emailDomain(email) !== emailDomain(row.contact_email)) {
      throw new AppError(400, `Use an organisation email ending in @${emailDomain(row.contact_email)}`);
    }

    const user = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (user.rows.length > 0) {
      throw new AppError(409, 'An account with this email already exists');
    }
    const open = await pool.query(
      `SELECT id FROM invitations WHERE investor_org_id = $1 AND email = $2 AND status = 'pending' AND expires_at > NOW()`,
      [row.id, email]
    );
    if (open.rows.length > 0) {
      throw new AppError(409, 'This analyst already has an open invitation. You can resend it after it expires');
    }

    const { token, hash } = createInviteToken();
    await pool.query(
      `INSERT INTO invitations (investor_org_id, email, token_hash, expires_at, invited_by)
       VALUES ($1, $2, $3, NOW() + INTERVAL '${INVITE_DAYS} days', $4)`,
      [row.id, email, hash, req.user!.id]
    );

    await logAction(req.user!.id, 'analyst_invited', null, `${email} invited to join "${row.name}"`);
    res.status(201).json({
      message: `Invitation created for ${email}. It expires in ${INVITE_DAYS} days`,
      link: inviteLink(token),
    });
  } catch (err) {
    next(err);
  }
}

// E2: sends an invitation again with a new link and a new 14-day expiry (the old link stops working)
export async function resendInvitation(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const row = await getOwnOrg(req.user!.id, toId(req.params.id, 'organisation'));
    if (row.deactivated_at) {
      throw new AppError(409, 'This organisation is deactivated');
    }
    const invitationId = toId(req.params.invitationId, 'invitation');

    const { token, hash } = createInviteToken();
    const result = await pool.query(
      `UPDATE invitations SET token_hash = $1, expires_at = NOW() + INTERVAL '${INVITE_DAYS} days', created_at = NOW()
       WHERE id = $2 AND investor_org_id = $3 AND status = 'pending'
       RETURNING email`,
      [hash, invitationId, row.id]
    );
    if (result.rows.length === 0) {
      throw new AppError(404, 'Invitation not found or already accepted');
    }

    await logAction(req.user!.id, 'invitation_resent', null, `Invitation to ${result.rows[0].email} resent ("${row.name}")`);
    res.json({ message: `New invitation link for ${result.rows[0].email}`, link: inviteLink(token) });
  } catch (err) {
    next(err);
  }
}

// A1: deactivates an organisation; its access to all shared startups is removed
export async function deactivateInvestorOrg(req: AuthRequest, res: Response, next: NextFunction) {
  const client = await pool.connect();
  try {
    const row = await getOwnOrg(req.user!.id, toId(req.params.id, 'organisation'));
    if (row.deactivated_at) {
      throw new AppError(409, 'This organisation is already deactivated');
    }

    // all three changes happen together, or not at all
    await client.query('BEGIN');
    await client.query('UPDATE investor_orgs SET deactivated_at = NOW() WHERE id = $1', [row.id]);
    const revoked = await client.query(
      'UPDATE access_grants SET revoked_at = NOW() WHERE LOWER(organisation) = LOWER($1) AND revoked_at IS NULL',
      [row.name]
    );
    await client.query(`UPDATE invitations SET status = 'cancelled' WHERE investor_org_id = $1 AND status = 'pending'`, [row.id]);
    await client.query('COMMIT');

    await logAction(
      req.user!.id,
      'investor_org_deactivated',
      null,
      `Investor organisation "${row.name}" deactivated; access to ${revoked.rowCount} startup(s) removed`
    );
    logger.info(`Investor organisation ${row.id} deactivated by user ${req.user?.id}`);
    res.json({ message: `"${row.name}" deactivated. Access to ${revoked.rowCount} shared startup(s) was removed` });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
}

// Step 5 (public): the registration page checks an invitation link before showing the form
export async function checkInvitation(req: Request, res: Response, next: NextFunction) {
  try {
    const token = String(req.params.token || '');
    const result = await pool.query(
      `SELECT i.email, i.status, i.expires_at, o.name, o.deactivated_at
       FROM invitations i JOIN investor_orgs o ON o.id = i.investor_org_id
       WHERE i.token_hash = $1`,
      [hashToken(token)]
    );
    const invite = result.rows[0];
    if (!invite || invite.status !== 'pending' || invite.deactivated_at) {
      throw new AppError(404, 'This invitation link is not valid. Please ask the incubator for a new one');
    }
    if (new Date(invite.expires_at) < new Date()) {
      throw new AppError(410, 'This invitation has expired. Please ask the incubator to resend it');
    }
    res.json({ email: invite.email, organisation: invite.name });
  } catch (err) {
    next(err);
  }
}
