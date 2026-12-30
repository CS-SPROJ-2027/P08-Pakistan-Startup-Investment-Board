/**
 * UC-022: Audit log page for the administrator.
 * Filter by startup, user, date range and action, open an entry for details,
 * and export the results as CSV. Bulk-download alerts are shown at the top,
 * and clicking one filters the log to that user (A1).
 */
import { useEffect, useState, FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api';

interface Entry {
  id: number;
  time: string;
  action: string;
  details: string | null;
  userId: number | null;
  userName: string | null;
  userEmail: string | null;
  userRole: string | null;
  userOrganisation: string | null;
  startupId: number | null;
  startupName: string | null;
}

interface Alert {
  userId: number;
  userName: string;
  userEmail: string;
  documents: number;
  startedAt: string;
}

const EMPTY_FILTERS = { startupId: '', userId: '', from: '', to: '', action: '' };

// Query string for the server. Dates become the exact start and end of those
// days in the administrator's own time zone (the database stores UTC).
function toQuery(params: URLSearchParams) {
  const query = new URLSearchParams(params);
  const from = query.get('from');
  const to = query.get('to');
  query.delete('from');
  query.delete('to');
  if (from) {
    query.set('fromTime', new Date(`${from}T00:00:00`).toISOString());
  }
  if (to) {
    const nextDay = new Date(`${to}T00:00:00`);
    nextDay.setDate(nextDay.getDate() + 1);
    query.set('toTime', nextDay.toISOString());
  }
  return query.toString();
}

function AdminAudit() {
  // filters live in the URL, so a filtered log can be opened from a link (A1)
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS, ...Object.fromEntries(searchParams) });
  const [entries, setEntries] = useState<Entry[]>([]);
  const [moreThanLimit, setMoreThanLimit] = useState(false);
  const [startups, setStartups] = useState<{ id: number; company_name: string }[]>([]);
  const [users, setUsers] = useState<{ id: number; full_name: string; email: string }[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [selected, setSelected] = useState<Entry | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // search again whenever the filters in the URL change
  useEffect(() => {
    setLoading(true);
    setError('');
    setSelected(null);
    apiRequest(`/admin/audit?${toQuery(searchParams)}`)
      .then((data) => {
        setEntries(data.entries);
        setMoreThanLimit(data.moreThanLimit);
        setStartups(data.startups);
        setUsers(data.users);
        setActions(data.actions);
        setAlerts(data.alerts);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [searchParams]);

  // only filters that have a value go into the URL
  function applyFilters(values: typeof filters) {
    const used = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''));
    setSearchParams(used);
  }

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    applyFilters(filters);
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    applyFilters(EMPTY_FILTERS);
  }

  // A1: show only what this user did
  function showUser(userId: number) {
    const values = { ...EMPTY_FILTERS, userId: String(userId) };
    setFilters(values);
    applyFilters(values);
  }

  async function openEntry(entry: Entry) {
    setError('');
    try {
      const data = await apiRequest(`/admin/audit/${entry.id}`);
      setSelected(data.entry);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  // the export needs the login token, so the file is fetched and then saved
  async function exportCsv() {
    setError('');
    const response = await fetch(`/api/admin/audit/export?${toQuery(searchParams)}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
    });
    if (!response.ok) {
      return setError('Could not export the audit log');
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    const today = new Date();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    link.download = `audit-log-${today.getFullYear()}-${month}-${day}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <h2>Audit Log</h2>
      <p className="muted">Entries cannot be changed or deleted. Your own searches, views and exports are logged too.</p>
      {error && <p className="error">{error}</p>}

      {alerts.map((alert) => (
        <div className="preview" key={alert.userId}>
          <strong>Bulk download alert:</strong> {alert.userName} ({alert.userEmail}) opened or downloaded {alert.documents}{' '}
          documents within 10 minutes, starting {new Date(alert.startedAt).toLocaleString()}.{' '}
          <button type="button" className="secondary" onClick={() => showUser(alert.userId)}>Show this user's activity</button>
        </div>
      ))}

      <form className="card" onSubmit={handleSearch}>
        <div className="filters">
          <div>
            <label htmlFor="startupId">Startup</label>
            <select id="startupId" value={filters.startupId} onChange={(e) => setFilters({ ...filters, startupId: e.target.value })}>
              <option value="">All startups</option>
              {startups.map((s) => (
                <option key={s.id} value={s.id}>{s.company_name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="userId">User</label>
            <select id="userId" value={filters.userId} onChange={(e) => setFilters({ ...filters, userId: e.target.value })}>
              <option value="">All users</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.full_name} ({u.email})</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="from">From</label>
            <input id="from" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
          </div>
          <div>
            <label htmlFor="to">To</label>
            <input id="to" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
          </div>
          <div>
            <label htmlFor="action">Action</label>
            <select id="action" value={filters.action} onChange={(e) => setFilters({ ...filters, action: e.target.value })}>
              <option value="">All actions</option>
              {actions.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
        </div>
        <button type="submit">Search</button>{' '}
        <button type="button" className="secondary" onClick={clearFilters}>Clear filters</button>{' '}
        <button type="button" className="secondary" onClick={exportCsv} disabled={entries.length === 0}>Export CSV</button>
      </form>

      {selected && (
        <div className="card">
          <h3>Entry #{selected.id}</h3>
          <p>Time: {new Date(selected.time).toLocaleString()}</p>
          <p>
            User: {selected.userName} ({selected.userEmail}), {selected.userRole}, {selected.userOrganisation}
          </p>
          <p>Action: {selected.action}</p>
          <p>Startup: {selected.startupName || '-'}</p>
          <p>Details: {selected.details || '-'}</p>
          <button type="button" className="secondary" onClick={() => setSelected(null)}>Close</button>
        </div>
      )}

      <div className="card">
        {loading && <p>Loading...</p>}
        {!loading && entries.length === 0 && (
          <p className="muted">No entries match these filters.</p>
        )}
        {!loading && entries.length > 0 && (
          <>
            <p className="muted">
              {moreThanLimit ? 'Showing the newest 500 entries. Use the filters to narrow the search.' : `${entries.length} entries, newest first.`}
            </p>
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>User</th>
                  <th>Action</th>
                  <th>Startup</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td>{new Date(entry.time).toLocaleString()}</td>
                    <td>
                      {entry.userName}
                      <div className="muted">{entry.userRole}</div>
                    </td>
                    <td>{entry.action}</td>
                    <td>{entry.startupName || '-'}</td>
                    <td>
                      <button type="button" className="secondary" onClick={() => openEntry(entry)}>Details</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}

export default AdminAudit;
