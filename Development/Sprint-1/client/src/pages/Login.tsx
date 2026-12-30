/**
 * UC-001: Login page.
 * Only approved accounts can log in. Pending or rejected users see a message.
 * Administrators then enter a 6-digit code from their authenticator app (MFA).
 * The first time, they scan a QR code to add PSIB to the app.
 */
import { useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { User } from '../types';
import { saveLogin } from '../auth';

interface Props {
  onLogin: (user: User) => void;
}

function Login({ onLogin }: Readonly<Props>) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  // set after the password is correct for an administrator
  const [mfaToken, setMfaToken] = useState('');
  const [qrCode, setQrCode] = useState('');
  const [secret, setSecret] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  function finishLogin(data: { token: string; user: User }) {
    saveLogin(data.token, data.user);
    onLogin(data.user);
    navigate(data.user.role === 'admin' ? '/admin/users' : '/dashboard');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest('/auth/login', 'POST', { email, password });
      if (data.mfaToken) {
        // administrator: show the code step (with a QR code the first time)
        setMfaToken(data.mfaToken);
        setQrCode(data.qrCode || '');
        setSecret(data.secret || '');
      } else {
        finishLogin(data);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function handleCode(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest('/auth/mfa', 'POST', { mfaToken, code });
      finishLogin(data);
    } catch (err) {
      setError((err as Error).message);
      setCode('');
    } finally {
      setLoading(false);
    }
  }

  // go back to the email and password step
  function startAgain() {
    setMfaToken('');
    setQrCode('');
    setSecret('');
    setCode('');
    setError('');
  }

  if (mfaToken) {
    return (
      <div className="card form-card">
        <h2>Authenticator code</h2>
        {qrCode && (
          <>
            <p>
              Set up two-step login: open Google Authenticator or Microsoft Authenticator on your phone, tap <strong>+</strong>{' '}
              and scan this QR code.
            </p>
            <img src={qrCode} alt="QR code for the authenticator app" width={200} height={200} />
            <p className="muted">Can't scan it? Enter this key in the app instead: {secret}</p>
          </>
        )}
        <form onSubmit={handleCode}>
          <label htmlFor="code">6-digit code from the app</label>
          <input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            autoFocus
            required
          />
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={loading || code.length !== 6}>
            {loading ? 'Checking...' : 'Verify'}
          </button>{' '}
          <button type="button" className="secondary" onClick={startAgain}>Back</button>
        </form>
      </div>
    );
  }

  return (
    <div className="card form-card">
      <h2>Login</h2>
      <form onSubmit={handleSubmit}>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />

        <label htmlFor="password">Password</label>
        <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />

        {error && <p className="error">{error}</p>}

        <button type="submit" disabled={loading}>
          {loading ? 'Logging in...' : 'Login'}
        </button>
      </form>
      <p>
        No account yet? <Link to="/register">Register</Link>
      </p>
    </div>
  );
}

export default Login;
