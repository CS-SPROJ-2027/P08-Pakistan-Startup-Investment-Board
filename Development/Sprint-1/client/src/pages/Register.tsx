/**
 * UC-001: Registration page.
 * The user picks a role and fills in their details.
 * All fields are required. Founders enter their company, others their organisation.
 * UC-003: an analyst opening an invitation link registers as an investor of the
 * inviting organisation, with the invited email.
 */
import { useEffect, useState, ChangeEvent, FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api';

const emptyForm = {
  role: 'founder',
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
  organisation: '',
};

function Register() {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite');
  const [invitedTo, setInvitedTo] = useState('');

  // check the invitation link and fill in the email and organisation
  useEffect(() => {
    if (!inviteToken) return;
    apiRequest(`/invitations/${inviteToken}`)
      .then((data) => {
        setInvitedTo(data.organisation);
        setForm((current) => ({ ...current, role: 'investor', email: data.email, organisation: data.organisation }));
      })
      .catch((err: Error) => setError(err.message));
  }, [inviteToken]);

  function handleChange(e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      const data = await apiRequest('/auth/register', 'POST', { ...form, inviteToken });
      setSuccess(data.message);
      setForm(emptyForm);
      setInvitedTo('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card form-card">
      <h2>Create an account</h2>
      {invitedTo && <p className="success">You were invited to join {invitedTo} as an investor analyst.</p>}
      <form onSubmit={handleSubmit}>
        <label htmlFor="role">I am a</label>
        <select id="role" name="role" value={form.role} onChange={handleChange} disabled={!!invitedTo}>
          <option value="founder">Founder</option>
          <option value="investor">Investor</option>
          <option value="incubator">Incubator Manager</option>
        </select>

        <label htmlFor="fullName">Full name</label>
        <input id="fullName" name="fullName" value={form.fullName} onChange={handleChange} required />

        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" value={form.email} onChange={handleChange} readOnly={!!invitedTo} required />

        <label htmlFor="organisation">{form.role === 'founder' ? 'Company name' : 'Organisation'}</label>
        <input
          id="organisation"
          name="organisation"
          value={form.organisation}
          onChange={handleChange}
          readOnly={!!invitedTo}
          required
        />

        <label htmlFor="password">Password (at least 8 characters)</label>
        <input id="password" name="password" type="password" value={form.password} onChange={handleChange} required />

        <label htmlFor="confirmPassword">Confirm password</label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          value={form.confirmPassword}
          onChange={handleChange}
          required
        />

        {error && <p className="error">{error}</p>}
        {success && <p className="success">{success}</p>}

        <button type="submit" disabled={loading}>
          {loading ? 'Registering...' : 'Register'}
        </button>
      </form>
      <p>
        Already have an account? <Link to="/login">Login</Link>
      </p>
    </div>
  );
}

export default Register;
