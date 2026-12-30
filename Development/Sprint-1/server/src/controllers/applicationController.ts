/**
 * UC-007: Receive and Rank Startup Applications.
 * Founders apply to an open program and agree to share their profile with the incubator.
 * The Incubator Manager sees the applications ranked by fit score (the program's weights
 * applied to the founder's readiness ratings) and accepts, waitlists or rejects them.
 * Accepted startups join the program's cohort, and founders and managers are notified.
 */
import { Response, NextFunction } from 'express';
import pool from '../config/db';
import logger from '../config/logger';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';
import { logAction } from '../utils/auditLog';
import { notifyUser, notifyOrganisation } from '../utils/notify';
import { calculateFitScore } from '../utils/fitScore';
import { SECTORS, STAGES, CITIES } from '../utils/profileRules';

const DECISIONS = new Set(['accepted', 'waitlisted', 'rejected']);

// Checks an id from the URL or body
function toId(value: unknown, name: string) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, `Invalid ${name} id`);
  }
  return id;
}

// The founder's profile row, or throws if there is none
async function getFounderProfile(founderId: number) {
  const result = await pool.query('SELECT * FROM startup_profiles WHERE founder_id = $1', [founderId]);
  if (result.rows.length === 0) {
    throw new AppError(404, 'Please create your startup profile first');
  }
  return result.rows[0];
}

// The founder's latest readiness report id, or null
async function getLatestReportId(profileId: number) {
  const result = await pool.query(
    'SELECT id FROM readiness_reports WHERE profile_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1',
    [profileId]
  );
  return result.rows.length > 0 ? (result.rows[0].id as number) : null;
}

// ---------- Founder ----------

// Open programs, the founder's applications, and whether the founder can apply (E2)
export async function getProgramsForFounder(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const profile = await getFounderProfile(req.user!.id);

    // a program takes applications while it is open and its closing date has not passed
    const programs = await pool.query(
      `SELECT p.id, p.name, p.organisation, p.sectors, p.stages,
              to_char(p.intake_start, 'YYYY-MM-DD') AS intake_start, to_char(p.intake_end, 'YYYY-MM-DD') AS intake_end
       FROM programs p
       WHERE p.status = 'open' AND p.intake_end >= CURRENT_DATE
       ORDER BY p.intake_end`
    );
    const applications = await pool.query(
      `SELECT a.id, a.program_id, a.status, a.created_at, p.name AS program_name, p.organisation
       FROM applications a
       JOIN programs p ON p.id = a.program_id
       WHERE a.profile_id = $1
       ORDER BY a.created_at DESC`,
      [profile.id]
    );

    res.json({
      programs: programs.rows,
      applications: applications.rows,
      profileReady: profile.status === 'ready_for_review',
      hasReport: (await getLatestReportId(profile.id)) !== null,
    });
  } catch (err) {
    next(err);
  }
}

// Step 1: the founder applies to a program
export async function applyToProgram(req: AuthRequest, res: Response, next: NextFunction) {
  const client = await pool.connect();
  try {
    const profile = await getFounderProfile(req.user!.id);
    const programId = toId(req.body.programId, 'program');

    // E1: the founder must agree to share the profile
    if (req.body.consent !== true) {
      throw new AppError(400, 'Please agree to share your profile with the incubator before applying');
    }
    // E2: the profile must be submitted ("Ready for review") and have a readiness report
    if (profile.status !== 'ready_for_review') {
      throw new AppError(400, 'Your profile is not "Ready for review" yet. Please complete and submit it first');
    }
    const reportId = await getLatestReportId(profile.id);
    if (!reportId) {
      throw new AppError(400, 'Please run a readiness check before applying');
    }

    const found = await pool.query(
      `SELECT id, name, organisation FROM programs WHERE id = $1 AND status = 'open' AND intake_end >= CURRENT_DATE`,
      [programId]
    );
    if (found.rows.length === 0) {
      throw new AppError(404, 'This program is not taking applications');
    }
    const program = found.rows[0];

    const existing = await pool.query('SELECT id FROM applications WHERE program_id = $1 AND profile_id = $2', [
      programId,
      profile.id,
    ]);
    if (existing.rows.length > 0) {
      throw new AppError(409, 'You have already applied to this program');
    }

    // the application and the access grant are saved together, or not at all
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO applications (program_id, profile_id, report_id, consent_given_at) VALUES ($1, $2, $3, NOW())`,
      [programId, profile.id, reportId]
    );
    // consent: the incubator gets access to the profile (the founder can remove it on the Access page)
    const grant = await client.query(
      'SELECT id FROM access_grants WHERE profile_id = $1 AND organisation = $2 AND revoked_at IS NULL',
      [profile.id, program.organisation]
    );
    if (grant.rows.length === 0) {
      await client.query(`INSERT INTO access_grants (profile_id, organisation, organisation_type) VALUES ($1, $2, 'incubator')`, [
        profile.id,
        program.organisation,
      ]);
    }
    await client.query('COMMIT');

    await logAction(req.user!.id, 'application_submitted', profile.id, `Applied to "${program.name}" (${program.organisation})`);
    // step 2: notify the incubator's managers
    await notifyOrganisation(
      program.organisation,
      'incubator',
      `New application from ${profile.company_name} to "${program.name}"`,
      `/programs/${programId}/applications`
    );

    logger.info(`Profile ${profile.id} applied to program ${programId}`);
    res.status(201).json({ message: `Application to "${program.name}" submitted` });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
}

// E3: the founder withdraws an application that has no decision yet
export async function withdrawApplication(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const profile = await getFounderProfile(req.user!.id);
    const applicationId = toId(req.params.id, 'application');

    const result = await pool.query(
      `UPDATE applications a SET status = 'withdrawn'
       FROM programs p
       WHERE a.id = $1 AND a.profile_id = $2 AND a.status = 'new' AND p.id = a.program_id
       RETURNING p.id AS program_id, p.name, p.organisation`,
      [applicationId, profile.id]
    );
    if (result.rows.length === 0) {
      throw new AppError(409, 'Only an application without a decision can be withdrawn');
    }

    const program = result.rows[0];
    await logAction(req.user!.id, 'application_withdrawn', profile.id, `Application to "${program.name}" withdrawn`);
    await notifyOrganisation(
      program.organisation,
      'incubator',
      `${profile.company_name} withdrew its application to "${program.name}"`,
      `/programs/${program.program_id}/applications`
    );
    res.json({ message: 'Application withdrawn' });
  } catch (err) {
    next(err);
  }
}

// ---------- Incubator Manager ----------

// The program, only if it belongs to the manager's organisation
async function getOwnProgram(userId: number, programId: number) {
  const result = await pool.query(
    `SELECT p.* FROM programs p JOIN users u ON u.id = $1
     WHERE p.id = $2 AND p.organisation = u.organisation AND p.status <> 'in_progress'`,
    [userId, programId]
  );
  if (result.rows.length === 0) {
    throw new AppError(404, 'Program not found');
  }
  return result.rows[0];
}

// Steps 3-5: applications of a program with their fit scores, filtered (A1) and sorted
export async function getProgramApplications(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const program = await getOwnProgram(req.user!.id, toId(req.params.id, 'program'));

    const result = await pool.query(
      `SELECT a.id, a.status, a.created_at, a.decided_at, a.profile_id,
              s.company_name, s.sector, s.stage, s.city, r.ratings, r.created_at AS report_date
       FROM applications a
       JOIN startup_profiles s ON s.id = a.profile_id
       JOIN readiness_reports r ON r.id = a.report_id
       WHERE a.program_id = $1`,
      [program.id]
    );

    // A1: only filter values from the fixed lists are used
    const sector = SECTORS.includes(req.query.sector as string) ? req.query.sector : '';
    const stage = STAGES.includes(req.query.stage as string) ? req.query.stage : '';
    const city = CITIES.includes(req.query.city as string) ? req.query.city : '';

    const applications = result.rows
      .filter((row) => (!sector || row.sector === sector) && (!stage || row.stage === stage) && (!city || row.city === city))
      .map((row) => {
        const fit = calculateFitScore(program.weights, row.ratings);
        return {
          id: row.id,
          profileId: row.profile_id,
          companyName: row.company_name,
          sector: row.sector,
          stage: row.stage,
          city: row.city,
          status: row.status,
          appliedAt: row.created_at,
          decidedAt: row.decided_at,
          reportDate: row.report_date,
          fitScore: fit.score,
          fitParts: fit.parts,
        };
      });

    // step 5: highest fit score first (no score goes last), or newest first
    if (req.query.sort === 'newest') {
      applications.sort((a, b) => new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime());
    } else {
      applications.sort((a, b) => (b.fitScore ?? -1) - (a.fitScore ?? -1));
    }

    res.json({
      program: { id: program.id, name: program.name, weights: program.weights, status: program.status },
      applications,
      sectors: SECTORS,
      stages: STAGES,
      cities: CITIES,
    });
  } catch (err) {
    next(err);
  }
}

// Steps 6-7: the manager accepts, waitlists or rejects an application
export async function decideApplication(req: AuthRequest, res: Response, next: NextFunction) {
  const client = await pool.connect();
  try {
    const program = await getOwnProgram(req.user!.id, toId(req.params.id, 'program'));
    const applicationId = toId(req.params.applicationId, 'application');
    const status = req.body.status;
    if (!DECISIONS.has(status)) {
      throw new AppError(400, 'Decision must be accepted, waitlisted or rejected');
    }

    const found = await pool.query(
      `SELECT a.*, s.company_name, s.founder_id FROM applications a
       JOIN startup_profiles s ON s.id = a.profile_id
       WHERE a.id = $1 AND a.program_id = $2`,
      [applicationId, program.id]
    );
    if (found.rows.length === 0) {
      throw new AppError(404, 'Application not found');
    }
    const application = found.rows[0];

    // a new or waitlisted application can be decided; accepted, rejected and withdrawn are final
    if (!['new', 'waitlisted'].includes(application.status)) {
      throw new AppError(409, `This application is already ${application.status}`);
    }

    // the decision and the cohort place are saved together
    await client.query('BEGIN');
    await client.query('UPDATE applications SET status = $1, decided_by = $2, decided_at = NOW() WHERE id = $3', [
      status,
      req.user!.id,
      applicationId,
    ]);
    if (status === 'accepted') {
      await client.query(
        `INSERT INTO cohort_members (cohort_id, profile_id)
         SELECT id, $1 FROM cohorts WHERE program_id = $2
         ON CONFLICT (cohort_id, profile_id) DO NOTHING`,
        [application.profile_id, program.id]
      );
    }
    await client.query('COMMIT');

    await logAction(
      req.user!.id,
      'application_decided',
      application.profile_id,
      `Application to "${program.name}" ${status} by ${program.organisation}`
    );
    await notifyUser(application.founder_id, `Your application to "${program.name}" was ${status}`, '/apply');

    res.json({ message: `${application.company_name} ${status}` });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
}

// ---------- Notifications ----------

// The logged-in user's latest notifications
export async function getNotifications(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const result = await pool.query(
      'SELECT id, message, link, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 10',
      [req.user!.id]
    );
    res.json({ notifications: result.rows });
  } catch (err) {
    next(err);
  }
}
