/**
 * Dashboard page shown after login.
 * Founders also see their startup profile status here.
 * Everyone sees their latest notifications (UC-007).
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api';
import { User } from '../types';

interface Props {
  user: User;
}

interface Notification {
  id: number;
  message: string;
  link: string | null;
  created_at: string;
}

interface ProfileSummary {
  companyName: string;
  status: string;
  completeness: number;
  latestVersion: number | null;
}

function Dashboard({ user }: Readonly<Props>) {
  const [summary, setSummary] = useState<ProfileSummary | null>(null);
  const [error, setError] = useState('');
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    apiRequest('/notifications')
      .then((data) => setNotifications(data.notifications))
      .catch(() => setNotifications([]));
  }, []);

  useEffect(() => {
    if (user.role !== 'founder') {
      return;
    }
    apiRequest('/profile')
      .then((data) =>
        setSummary({
          companyName: data.profile.companyName,
          status: data.status,
          completeness: data.completeness,
          latestVersion: data.latestVersion,
        })
      )
      .catch((err: Error) => setError(err.message));
  }, [user.role]);

  return (
    <div>
      <div className="card">
        <h2>Welcome, {user.fullName}</h2>
        <p>You are logged in as: {user.role}</p>
        {(user.role === 'investor' || user.role === 'incubator') && (
          <p>
            <Link to="/startups">See startups shared with your organisation</Link>
          </p>
        )}
        {user.role === 'incubator' && (
          <p>
            <Link to="/programs">Set up and manage incubation programs</Link>
          </p>
        )}
      </div>

      {user.role === 'founder' && (
        <div className="card">
          <h3>My startup</h3>
          {error && <p className="error">{error}</p>}
          {summary && (
            <>
              <p>Company: {summary.companyName || 'Not entered yet'}</p>
              <p>
                Status: <strong>{summary.status === 'ready_for_review' ? 'Ready for review' : 'Draft'}</strong>
                {summary.latestVersion && ` (last submitted: version ${summary.latestVersion})`}
              </p>
              <p>Completeness: {summary.completeness}%</p>
              <div className="progress">
                <div className="progress-fill" style={{ width: `${summary.completeness}%` }} />
              </div>
            </>
          )}
          <p>
            <Link to="/profile">Go to my startup profile</Link>
          </p>
          <p>
            <Link to="/data-room">Upload documents to my data room</Link>
          </p>
          <p>
            <Link to="/readiness">Run a readiness check</Link>
          </p>
          <p>
            <Link to="/apply">Apply to incubation programs</Link>
          </p>
        </div>
      )}

      <div className="card">
        <h3>Notifications</h3>
        {notifications.length === 0 ? (
          <p className="muted">No notifications yet.</p>
        ) : (
          <ul>
            {notifications.map((n) => (
              <li key={n.id}>
                {n.link ? <Link to={n.link}>{n.message}</Link> : n.message}{' '}
                <span className="muted">({new Date(n.created_at).toLocaleString()})</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default Dashboard;
