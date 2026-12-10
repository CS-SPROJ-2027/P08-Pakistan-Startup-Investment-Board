/**
 * UC-002: Set Up Program and Cohort.
 * An Incubator Manager creates a program (name, intake dates, target sectors
 * and stages, criteria weights). The form is autosaved while it is filled in.
 * Saving the program creates its empty cohort, and the manager opens
 * applications now or keeps the program as a draft.
 */
import { Response, NextFunction } from 'express';
import pool from '../config/db';
import logger from '../config/logger';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';
import { logAction } from '../utils/auditLog';
import { cleanProgram, validateProgram, ProgramInput } from '../utils/programRules';
import { SECTORS, STAGES } from '../utils/profileRules';
import { RUBRIC_CATEGORIES, RUBRIC_VERSION } from '../utils/readinessRules';

// The manager's organisation, programs are shared by managers of the same organisation
async function getOrganisation(userId: number) {
  const result = await pool.query('SELECT organisation FROM users WHERE id = $1', [userId]);
  return result.rows[0].organisation as string;
}

// Turns a database row into what the page needs
function rowToProgram(row: any) {
  return {
    id: row.id,
    name: row.name,
    // DATE columns come back as Date objects
    intakeStart: row.intake_start ? toDateText(row.intake_start) : '',
    intakeEnd: row.intake_end ? toDateText(row.intake_end) : '',
    sectors: row.sectors,
    stages: row.stages,
    weights: row.weights,
    rubricVersion: row.rubric_version,
    status: row.status,
    cohortName: row.cohort_name || null,
    cohortSize: Number(row.cohort_size || 0),
    applicationCount: Number(row.application_count || 0),
    createdBy: row.created_by_name || null,
    updatedAt: row.updated_at,
  };
}

// Date -> "2026-12-31" using the local date (not UTC, which could move it a day)
function toDateText(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

// The manager's own unfinished program (only one at a time), or undefined
async function findInProgress(userId: number) {
  const result = await pool.query(`SELECT * FROM programs WHERE created_by = $1 AND status = 'in_progress'`, [userId]);
  return result.rows[0];
}

// Lists the organisation's saved programs and the manager's unfinished one (A2)
export async function getPrograms(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const organisation = await getOrganisation(req.user!.id);
    const result = await pool.query(
      `SELECT p.*, c.name AS cohort_name, u.full_name AS created_by_name,
              (SELECT COUNT(*) FROM cohort_members m WHERE m.cohort_id = c.id) AS cohort_size,
              (SELECT COUNT(*) FROM applications a WHERE a.program_id = p.id AND a.status <> 'withdrawn') AS application_count
       FROM programs p
       JOIN users u ON u.id = p.created_by
       LEFT JOIN cohorts c ON c.program_id = p.id
       WHERE p.organisation = $1 AND p.status <> 'in_progress'
       ORDER BY p.created_at DESC`,
      [organisation]
    );
    const inProgress = await findInProgress(req.user!.id);

    res.json({
      programs: result.rows.map(rowToProgram),
      inProgress: inProgress ? rowToProgram(inProgress) : null,
      categories: RUBRIC_CATEGORIES,
      sectors: SECTORS,
      stages: STAGES,
      rubricVersion: RUBRIC_VERSION,
    });
  } catch (err) {
    next(err);
  }
}

// Writes the form values to the manager's unfinished program, or starts one
async function saveInProgress(userId: number, program: ProgramInput) {
  const values = [
    program.name,
    program.intakeStart || null,
    program.intakeEnd || null,
    JSON.stringify(program.sectors),
    JSON.stringify(program.stages),
    JSON.stringify(program.weights),
  ];
  const existing = await findInProgress(userId);
  if (existing) {
    await pool.query(
      `UPDATE programs SET name = $1, intake_start = $2, intake_end = $3, sectors = $4, stages = $5,
         weights = $6, updated_at = NOW()
       WHERE id = $7 AND created_by = $8 AND status = 'in_progress'`,
      [...values, existing.id, userId]
    );
    return existing.id as number;
  }
  const organisation = await getOrganisation(userId);
  const created = await pool.query(
    `INSERT INTO programs (name, intake_start, intake_end, sectors, stages, weights, organisation, created_by, rubric_version, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'in_progress') RETURNING id`,
    [...values, organisation, userId, RUBRIC_VERSION]
  );
  return created.rows[0].id as number;
}

// Autosave: keeps the form as it is, missing fields are allowed here
export async function autosaveProgram(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    await saveInProgress(req.user!.id, cleanProgram(req.body));
    res.json({ message: 'Draft saved' });
  } catch (err) {
    next(err);
  }
}

// Saves the program and creates its empty cohort. openNow decides "open" or "draft" (A1)
export async function saveProgram(req: AuthRequest, res: Response, next: NextFunction) {
  const program = cleanProgram(req.body);

  // E1 and E2: nothing is saved, each wrong field gets its own message
  const fieldErrors = validateProgram(program);
  if (Object.keys(fieldErrors).length > 0) {
    return next(new AppError(400, 'Please fix the highlighted fields', { fieldErrors }));
  }

  const status = req.body.openNow === true ? 'open' : 'draft';
  const client = await pool.connect();
  try {
    const id = await saveInProgress(req.user!.id, program);

    // e.g. "Spring 2027" -> "Spring 2027 cohort", but "Spring 2027 Cohort" stays as it is
    const cohortName = /cohort$/i.test(program.name) ? program.name : `${program.name} cohort`;

    // program and cohort are saved together, or not at all
    await client.query('BEGIN');
    await client.query(`UPDATE programs SET status = $1, updated_at = NOW() WHERE id = $2 AND status = 'in_progress'`, [
      status,
      id,
    ]);
    await client.query('INSERT INTO cohorts (program_id, name) VALUES ($1, $2)', [id, cohortName]);
    await client.query('COMMIT');

    await logAction(
      req.user!.id,
      'program_created',
      null,
      `Program "${program.name}" created (${status === 'open' ? 'applications open' : 'draft'})`
    );
    logger.info(`User ${req.user?.id} created program ${id}`);
    res.status(201).json({
      message: status === 'open' ? `"${program.name}" saved and open for applications` : `"${program.name}" saved as a draft`,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
}

// A1: opens applications for a program that was saved as a draft
export async function openApplications(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const programId = Number(req.params.id);
    if (!Number.isInteger(programId) || programId <= 0) {
      throw new AppError(400, 'Invalid program id');
    }
    const organisation = await getOrganisation(req.user!.id);

    // only a draft of the manager's own organisation can be opened
    const result = await pool.query(
      `UPDATE programs SET status = 'open', updated_at = NOW()
       WHERE id = $1 AND organisation = $2 AND status = 'draft'
       RETURNING name`,
      [programId, organisation]
    );
    if (result.rows.length === 0) {
      throw new AppError(404, 'Program not found or already open');
    }

    await logAction(req.user!.id, 'applications_opened', null, `Applications opened for "${result.rows[0].name}"`);
    res.json({ message: `Applications are now open for "${result.rows[0].name}"` });
  } catch (err) {
    next(err);
  }
}
