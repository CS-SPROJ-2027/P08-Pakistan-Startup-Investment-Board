/**
 * UC-007: Applications to one program, for the Incubator Manager.
 * Ranked by fit score (the program's weights applied to each startup's readiness
 * ratings), with filters by sector, stage and city (A1). The manager opens an
 * application to see how its score was worked out and records a decision.
 */
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest } from '../api';

interface FitPart {
  category: string;
  weight: number;
  rating: number | null;
  points: number | null;
}

interface Application {
  id: number;
  profileId: number;
  companyName: string;
  sector: string;
  stage: string;
  city: string;
  status: string;
  appliedAt: string;
  reportDate: string;
  fitScore: number | null;
  fitParts: FitPart[];
}

const STATUS_TEXT: Record<string, string> = {
  new: 'New',
  accepted: 'Accepted',
  waitlisted: 'Waitlisted',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

function ProgramApplications() {
  const { id } = useParams();
  const [programName, setProgramName] = useState('');
  const [applications, setApplications] = useState<Application[]>([]);
  const [lists, setLists] = useState<{ sectors: string[]; stages: string[]; cities: string[] }>({ sectors: [], stages: [], cities: [] });
  const [filters, setFilters] = useState({ sector: '', stage: '', city: '', sort: 'fit' });
  const [openId, setOpenId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadApplications() {
    try {
      const query = new URLSearchParams(filters).toString();
      const data = await apiRequest(`/programs/${id}/applications?${query}`);
      setProgramName(data.program.name);
      setApplications(data.applications);
      setLists({ sectors: data.sectors, stages: data.stages, cities: data.cities });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  // reload when a filter or the sort order changes
  useEffect(() => {
    void loadApplications();
  }, [id, filters]);

  async function decide(application: Application, status: string) {
    setError('');
    setMessage('');
    try {
      const data = await apiRequest(`/programs/${id}/applications/${application.id}/decision`, 'POST', { status });
      setMessage(data.message);
      void loadApplications();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (loading) {
    return <p>Loading...</p>;
  }

  const opened = applications.find((a) => a.id === openId);

  return (
    <div>
      <h2>Applications: {programName}</h2>
      <p className="muted">
        Fit score = the program's criteria weights applied to each startup's readiness ratings (0-100). Categories that are
        "Not assessed" are left out. <Link to="/programs">Back to programs</Link>
      </p>
      {error && <p className="error">{error}</p>}
      {message && <p className="success">{message}</p>}

      <div className="card filters">
        <div>
          <label htmlFor="sector">Sector</label>
          <select id="sector" value={filters.sector} onChange={(e) => setFilters({ ...filters, sector: e.target.value })}>
            <option value="">All sectors</option>
            {lists.sectors.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="stage">Stage</label>
          <select id="stage" value={filters.stage} onChange={(e) => setFilters({ ...filters, stage: e.target.value })}>
            <option value="">All stages</option>
            {lists.stages.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="city">City</label>
          <select id="city" value={filters.city} onChange={(e) => setFilters({ ...filters, city: e.target.value })}>
            <option value="">All cities</option>
            {lists.cities.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="sort">Sort by</label>
          <select id="sort" value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
            <option value="fit">Fit score (highest first)</option>
            <option value="newest">Newest first</option>
          </select>
        </div>
      </div>

      {opened && (
        <div className="card">
          <h3>
            {opened.companyName}: fit score {opened.fitScore === null ? 'Not assessed' : `${opened.fitScore} / 100`}
          </h3>
          <p className="muted">From the readiness report of {new Date(opened.reportDate).toLocaleDateString()}</p>
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th>Rating</th>
                <th>Weight</th>
                <th>Points</th>
              </tr>
            </thead>
            <tbody>
              {opened.fitParts.map((part) => (
                <tr key={part.category}>
                  <td>{part.category}</td>
                  <td>{part.rating === null ? 'Not assessed' : `${part.rating} / 5`}</td>
                  <td>{part.weight}%</td>
                  <td>{part.points ?? 'Left out'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            <Link to={`/startups/${opened.profileId}`}>View full profile</Link>
          </p>
          {opened.status === 'new' || opened.status === 'waitlisted' ? (
            <p>
              <button type="button" onClick={() => decide(opened, 'accepted')}>Accept</button>{' '}
              {opened.status === 'new' && (
                <button type="button" className="secondary" onClick={() => decide(opened, 'waitlisted')}>Waitlist</button>
              )}{' '}
              <button type="button" className="secondary" onClick={() => decide(opened, 'rejected')}>Reject</button>
            </p>
          ) : (
            <p>
              <strong>{STATUS_TEXT[opened.status]}</strong>
            </p>
          )}
          <button type="button" className="secondary" onClick={() => setOpenId(null)}>Close</button>
        </div>
      )}

      <div className="card">
        {applications.length === 0 ? (
          <p className="muted">No applications match.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Startup</th>
                <th>Sector</th>
                <th>Stage</th>
                <th>City</th>
                <th>Fit score</th>
                <th>Status</th>
                <th>Applied</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {applications.map((application) => (
                <tr key={application.id}>
                  <td>{application.companyName}</td>
                  <td>{application.sector}</td>
                  <td>{application.stage}</td>
                  <td>{application.city || '-'}</td>
                  <td>
                    <strong>{application.fitScore ?? 'Not assessed'}</strong>
                  </td>
                  <td>{STATUS_TEXT[application.status]}</td>
                  <td>{new Date(application.appliedAt).toLocaleDateString()}</td>
                  <td>
                    <button type="button" className="secondary" onClick={() => setOpenId(application.id)}>Open</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export default ProgramApplications;
