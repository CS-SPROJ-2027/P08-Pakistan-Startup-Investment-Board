/**
 * UC-007: Founders see open incubation programs, apply (after agreeing to share
 * their profile), and follow or withdraw their applications.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api';

interface OpenProgram {
  id: number;
  name: string;
  organisation: string;
  sectors: string[];
  stages: string[];
  intake_start: string;
  intake_end: string;
}

interface Application {
  id: number;
  program_id: number;
  program_name: string;
  organisation: string;
  status: string;
  created_at: string;
}

const STATUS_TEXT: Record<string, string> = {
  new: 'New (waiting for a decision)',
  accepted: 'Accepted',
  waitlisted: 'Waitlisted',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

function ApplyPrograms() {
  const [programs, setPrograms] = useState<OpenProgram[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [profileReady, setProfileReady] = useState(false);
  const [hasReport, setHasReport] = useState(false);
  const [consent, setConsent] = useState<Record<number, boolean>>({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadPage() {
    try {
      const data = await apiRequest('/applications');
      setPrograms(data.programs);
      setApplications(data.applications);
      setProfileReady(data.profileReady);
      setHasReport(data.hasReport);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPage();
  }, []);

  async function apply(program: OpenProgram) {
    setError('');
    setMessage('');
    // E1: same check as the server, so the founder gets a quick message
    if (!consent[program.id]) {
      return setError('Please agree to share your profile with the incubator before applying');
    }
    try {
      const data = await apiRequest('/applications', 'POST', { programId: program.id, consent: true });
      setMessage(data.message);
      void loadPage();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function withdraw(application: Application) {
    setError('');
    setMessage('');
    try {
      const data = await apiRequest(`/applications/${application.id}/withdraw`, 'POST');
      setMessage(data.message);
      void loadPage();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (loading) {
    return <p>Loading...</p>;
  }

  const appliedTo = (programId: number) => applications.find((a) => a.program_id === programId);

  return (
    <div>
      <h2>Incubation Programs</h2>
      {error && <p className="error">{error}</p>}
      {message && <p className="success">{message}</p>}

      {/* E2: the profile must be submitted and have a readiness report */}
      {!profileReady && (
        <p className="error">
          Your profile is not "Ready for review" yet. <Link to="/profile">Complete and submit your profile</Link> before
          applying.
        </p>
      )}
      {profileReady && !hasReport && (
        <p className="error">
          Please <Link to="/readiness">run a readiness check</Link> before applying. Incubators rank applications using it.
        </p>
      )}

      {programs.length === 0 && <p className="muted">No programs are taking applications right now.</p>}

      {programs.map((program) => {
        const applied = appliedTo(program.id);
        return (
          <div className="card" key={program.id}>
            <h3>
              {program.name} <span className="muted">by {program.organisation}</span>
            </h3>
            <p>
              Applications: {program.intake_start} to {program.intake_end}
            </p>
            <p>Sectors: {program.sectors.join(', ')}</p>
            <p>Stages: {program.stages.join(', ')}</p>

            {applied ? (
              <p>
                <strong>You applied:</strong> {STATUS_TEXT[applied.status]}
              </p>
            ) : (
              <>
                <label className="inline">
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={!!consent[program.id]}
                    onChange={(e) => setConsent({ ...consent, [program.id]: e.target.checked })}
                  />{' '}
                  I agree to share my startup profile with {program.organisation}
                </label>
                <p>
                  <button type="button" onClick={() => apply(program)} disabled={!profileReady || !hasReport}>
                    Apply
                  </button>
                </p>
              </>
            )}
          </div>
        );
      })}

      <div className="card">
        <h3>My applications</h3>
        {applications.length === 0 ? (
          <p className="muted">You have not applied to any program yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Program</th>
                <th>Incubator</th>
                <th>Applied</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {applications.map((application) => (
                <tr key={application.id}>
                  <td>{application.program_name}</td>
                  <td>{application.organisation}</td>
                  <td>{new Date(application.created_at).toLocaleDateString()}</td>
                  <td>{STATUS_TEXT[application.status]}</td>
                  <td>
                    {application.status === 'new' && (
                      <button type="button" className="secondary" onClick={() => withdraw(application)}>Withdraw</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="muted">
          Applying shares your profile with the incubator. You can remove their access on the <Link to="/access">Access</Link>{' '}
          page.
        </p>
      </div>
    </div>
  );
}

export default ApplyPrograms;
