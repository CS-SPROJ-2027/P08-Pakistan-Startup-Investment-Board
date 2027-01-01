/**
 * UC-002: List of the organisation's incubation programs.
 * The manager can start a new program, continue an unfinished one,
 * or open applications for a program saved as a draft.
 */
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiRequest } from '../api';

interface Program {
  id: number;
  name: string;
  intakeStart: string;
  intakeEnd: string;
  sectors: string[];
  stages: string[];
  status: string;
  cohortName: string | null;
  cohortSize: number;
  applicationCount: number;
  createdBy: string | null;
}

function Programs() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [inProgress, setInProgress] = useState<Program | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;

  async function loadPrograms() {
    try {
      const data = await apiRequest('/programs');
      setPrograms(data.programs);
      setInProgress(data.inProgress);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPrograms();
  }, []);

  async function openApplications(program: Program) {
    setError('');
    setMessage('');
    try {
      const data = await apiRequest(`/programs/${program.id}/open`, 'POST');
      setMessage(data.message);
      void loadPrograms();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (loading) {
    return <p>Loading...</p>;
  }

  return (
    <div>
      <h2>Programs</h2>
      {notice && !message && <p className="success">{notice}</p>}
      {message && <p className="success">{message}</p>}
      {error && <p className="error">{error}</p>}

      <p>
        <Link to="/programs/new">{inProgress ? 'Continue unfinished program' : 'Create program'}</Link>
        {inProgress && <span className="muted"> ({inProgress.name || 'no name yet'}, autosaved)</span>}
      </p>

      <div className="card">
        {programs.length === 0 ? (
          <p className="muted">Your organisation has no programs yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Program</th>
                <th>Intake</th>
                <th>Sectors</th>
                <th>Stages</th>
                <th>Cohort</th>
                <th>Applications</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {programs.map((program) => (
                <tr key={program.id}>
                  <td>
                    {program.name}
                    <div className="muted">by {program.createdBy}</div>
                  </td>
                  <td>
                    {program.intakeStart} to {program.intakeEnd}
                  </td>
                  <td>{program.sectors.join(', ')}</td>
                  <td>{program.stages.join(', ')}</td>
                  <td>
                    {program.cohortName} ({program.cohortSize} startups)
                  </td>
                  <td>
                    {program.status === 'open' ? (
                      <strong>Open</strong>
                    ) : (
                      <>
                        Draft{' '}
                        <button type="button" className="secondary" onClick={() => openApplications(program)}>
                          Open applications
                        </button>
                      </>
                    )}
                  </td>
                  <td>
                    <Link to={`/programs/${program.id}/applications`}>View applications ({program.applicationCount})</Link>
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

export default Programs;
