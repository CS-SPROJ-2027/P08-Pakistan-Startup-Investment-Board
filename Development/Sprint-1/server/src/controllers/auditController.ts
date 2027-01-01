/**
 * UC-022: Review Audit Log.
 * The administrator searches the audit log by startup, user, date range and action,
 * opens an entry and exports the results as a CSV file. The administrator's own
 * searches, views and exports are logged too. No one can change or delete an
 * entry: the API refuses it (and logs the attempt) and the database blocks it.
 */
import { Response, NextFunction } from 'express';
import pool from '../config/db';
import logger from '../config/logger';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';
import { logAction } from '../utils/auditLog';
import { logSafe } from '../utils/logSafe';

// A1: more than this many documents in 10 minutes raises a bulk-download alert
const BULK_LIMIT = 20;
const MAX_ROWS = 500;

const ENTRY_SQL = `
  SELECT a.id, a.created_at, a.action, a.details, a.profile_id,
         u.id AS user_id, u.full_name, u.email, u.role, u.organisation,
         p.company_name
  FROM audit_log a
  LEFT JOIN users u ON u.id = a.user_id
  LEFT JOIN startup_profiles p ON p.id = a.profile_id`;

interface Filters {
  startupId: number | null;
  userId: number | null;
  from: string;
  to: string;
  action: string;
}

// Reads the filters from the query string; anything not valid is ignored
function readFilters(query: any): Filters {
  const id = (value: unknown) => {
    const number = Number(value);
    return Number.isInteger(number) && number > 0 ? number : null;
  };
  // the browser sends the start and end of the chosen days as exact times,
  // so the search follows the administrator's own time zone
  const time = (value: unknown) =>
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : '';
  return {
    startupId: id(query.startupId),
    userId: id(query.userId),
    from: time(query.fromTime),
    to: time(query.toTime),
    action: typeof query.action === 'string' && /^[a-z_]{1,50}$/.test(query.action) ? query.action : '',
  };
}

// Turns the filters into a WHERE clause with $1, $2... values (never pasted into the SQL)
function buildWhere(filters: Filters) {
  const conditions: string[] = [];
  const values: (string | number)[] = [];
  if (filters.startupId) {
    values.push(filters.startupId);
    conditions.push(`a.profile_id = $${values.length}`);
  }
  if (filters.userId) {
    values.push(filters.userId);
    conditions.push(`a.user_id = $${values.length}`);
  }
  if (filters.from) {
    values.push(filters.from);
    conditions.push(`a.created_at >= $${values.length}::timestamptz`);
  }
  if (filters.to) {
    values.push(filters.to);
    conditions.push(`a.created_at < $${values.length}::timestamptz`);
  }
  if (filters.action) {
    values.push(filters.action);
    conditions.push(`a.action = $${values.length}`);
  }
  return { where: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '', values };
}

// Short text of the filters for the administrator's own log entry
function describeFilters(filters: Filters) {
  const parts = [];
  if (filters.startupId) parts.push(`startup #${filters.startupId}`);
  if (filters.userId) parts.push(`user #${filters.userId}`);
  if (filters.from || filters.to) parts.push(`${filters.from.slice(0, 16) || 'start'} to ${filters.to.slice(0, 16) || 'now'}`);
  if (filters.action) parts.push(`action ${filters.action}`);
  return parts.length > 0 ? parts.join(', ') : 'no filters';
}

function rowToEntry(row: any) {
  return {
    id: row.id,
    time: row.created_at,
    action: row.action,
    details: row.details,
    userId: row.user_id,
    userName: row.full_name,
    userEmail: row.email,
    userRole: row.role,
    userOrganisation: row.organisation,
    startupId: row.profile_id,
    startupName: row.company_name,
  };
}

// A1: users who downloaded or opened more than 20 documents within 10 minutes (last 30 days)
async function getBulkAlerts() {
  const result = await pool.query(
    `SELECT a.user_id, u.full_name, u.email, a.created_at,
            COUNT(*) OVER (PARTITION BY a.user_id ORDER BY a.created_at
                           RANGE BETWEEN CURRENT ROW AND INTERVAL '10 minutes' FOLLOWING) AS documents
     FROM audit_log a
     JOIN users u ON u.id = a.user_id
     WHERE a.action IN ('document_downloaded', 'document_viewed')
       AND a.created_at > NOW() - INTERVAL '30 days'`
  );

  // keep the worst 10 minutes of each user
  const alerts: Record<number, { userId: number; userName: string; userEmail: string; documents: number; startedAt: Date }> = {};
  for (const row of result.rows) {
    const documents = Number(row.documents);
    if (documents > BULK_LIMIT && (!alerts[row.user_id] || documents > alerts[row.user_id].documents)) {
      alerts[row.user_id] = { userId: row.user_id, userName: row.full_name, userEmail: row.email, documents, startedAt: row.created_at };
    }
  }
  return Object.values(alerts);
}

// Searches the log, newest first, and returns the lists for the filter dropdowns
export async function searchAuditLog(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const filters = readFilters(req.query);
    const { where, values } = buildWhere(filters);

    const result = await pool.query(`${ENTRY_SQL} ${where} ORDER BY a.created_at DESC, a.id DESC LIMIT ${MAX_ROWS + 1}`, values);
    const startups = await pool.query(`SELECT id, company_name FROM startup_profiles WHERE company_name <> '' ORDER BY company_name`);
    const actions = await pool.query('SELECT DISTINCT action FROM audit_log ORDER BY action');
    const users = await pool.query('SELECT id, full_name, email FROM users ORDER BY full_name');

    // the administrator's own access is logged (step 6)
    await logAction(req.user!.id, 'audit_searched', null, `Audit log searched: ${describeFilters(filters)}`);

    res.json({
      entries: result.rows.slice(0, MAX_ROWS).map(rowToEntry),
      moreThanLimit: result.rows.length > MAX_ROWS,
      startups: startups.rows,
      actions: actions.rows.map((row) => row.action),
      users: users.rows,
      alerts: await getBulkAlerts(),
    });
  } catch (err) {
    next(err);
  }
}

// Step 4: one entry with all its details
export async function getAuditEntry(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const entryId = Number(req.params.id);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      throw new AppError(400, 'Invalid entry id');
    }
    const result = await pool.query(`${ENTRY_SQL} WHERE a.id = $1`, [entryId]);
    if (result.rows.length === 0) {
      throw new AppError(404, 'Entry not found');
    }

    await logAction(req.user!.id, 'audit_entry_viewed', null, `Audit entry #${entryId} viewed`);
    res.json({ entry: rowToEntry(result.rows[0]) });
  } catch (err) {
    next(err);
  }
}

// One CSV cell: wrapped in quotes, quotes inside doubled.
// A leading = + - @ is escaped so Excel does not run it as a formula.
function csvCell(value: string | number | null) {
  let text = String(value ?? '');
  if (/^[=+\-@]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replaceAll('"', '""')}"`;
}

// Step 5: the search results as a CSV file
export async function exportAuditLog(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const filters = readFilters(req.query);
    const { where, values } = buildWhere(filters);
    const result = await pool.query(`${ENTRY_SQL} ${where} ORDER BY a.created_at DESC, a.id DESC LIMIT 5000`, values);

    const header = ['Entry', 'Time', 'User', 'Email', 'Role', 'Organisation', 'Action', 'Startup', 'Details'];
    const lines = [header.map(csvCell).join(',')];
    for (const row of result.rows) {
      const time = new Date(row.created_at).toISOString();
      lines.push(
        [row.id, time, row.full_name, row.email, row.role, row.organisation, row.action, row.company_name, row.details]
          .map(csvCell)
          .join(',')
      );
    }

    await logAction(
      req.user!.id,
      'audit_exported',
      null,
      `Audit log exported (${result.rows.length} entries): ${describeFilters(filters)}`.slice(0, 300)
    );

    const today = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="audit-log-${today}.csv"`);
    res.send(lines.join('\n'));
  } catch (err) {
    next(err);
  }
}

// E2: changing or deleting an entry is never allowed, for any role. The attempt is logged.
export async function refuseAuditChange(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    await logAction(req.user!.id, 'audit_change_refused', null, `${req.method} ${req.originalUrl} refused`.slice(0, 300));
    logger.warn(`User ${logSafe(req.user?.id)} tried to ${logSafe(req.method)} ${logSafe(req.originalUrl)}`);
    throw new AppError(403, 'Audit log entries cannot be changed or deleted');
  } catch (err) {
    next(err);
  }
}
