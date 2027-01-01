/**
 * UC-003: Investor Network page for Incubator Managers.
 * Add or edit investor organisations with their preferences, invite analysts
 * by organisation email (the link is shown to copy, as email is not set up yet),
 * resend expired invitations, and deactivate an organisation.
 */
import { useEffect, useState, FormEvent } from 'react';
import { apiRequest, ApiError } from '../api';

interface InvestorOrg {
  id: number;
  name: string;
  orgType: string;
  contactName: string;
  contactEmail: string;
  sectors: string[];
  stages: string[];
  ticketMin: number;
  ticketMax: number;
  status: string;
  analysts: number;
}

interface Analyst {
  full_name: string;
  email: string;
  status: string;
}

interface Invitation {
  id: number;
  email: string;
  status: string;
  expires_at: string;
}

const EMPTY_FORM = {
  name: '',
  orgType: '',
  contactName: '',
  contactEmail: '',
  sectors: [] as string[],
  stages: [] as string[],
  ticketMin: '',
  ticketMax: '',
};

// ticks or unticks a sector or stage
function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function InvestorNetwork() {
  const [organisations, setOrganisations] = useState<InvestorOrg[]>([]);
  const [lists, setLists] = useState({ orgTypes: [] as string[], sectors: [] as string[], stages: [] as string[] });
  // form is shown when adding (editingId = null) or editing (editingId = id)
  const [form, setForm] = useState<typeof EMPTY_FORM | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<InvestorOrg | null>(null);
  const [analysts, setAnalysts] = useState<Analyst[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function loadList() {
    try {
      const data = await apiRequest('/investor-network');
      setOrganisations(data.organisations);
      setLists({ orgTypes: data.orgTypes, sectors: data.sectors, stages: data.stages });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function openOrg(id: number) {
    setError('');
    setInviteLink('');
    try {
      const data = await apiRequest(`/investor-network/${id}`);
      setSelected(data.organisation);
      setAnalysts(data.analysts);
      setInvitations(data.invitations);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  useEffect(() => {
    void loadList();
  }, []);

  function startAdd() {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setFieldErrors({});
    setSelected(null);
  }

  function startEdit(org: InvestorOrg) {
    setForm({
      name: org.name,
      orgType: org.orgType,
      contactName: org.contactName,
      contactEmail: org.contactEmail,
      sectors: org.sectors,
      stages: org.stages,
      ticketMin: String(org.ticketMin),
      ticketMax: String(org.ticketMax),
    });
    setEditingId(org.id);
    setFieldErrors({});
  }

  async function saveOrg(e: FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    setFieldErrors({});
    try {
      const data = editingId
        ? await apiRequest(`/investor-network/${editingId}`, 'PUT', form!)
        : await apiRequest('/investor-network', 'POST', form!);
      setMessage(data.message);
      setForm(null);
      await loadList();
      void openOrg(editingId || data.id);
    } catch (err) {
      if (err instanceof ApiError && err.data.fieldErrors) {
        setFieldErrors(err.data.fieldErrors);
      }
      // E1: the name already exists, show that record instead
      if (err instanceof ApiError && err.data.existing) {
        setForm(null);
        void openOrg(err.data.existing.id);
      }
      setError((err as Error).message);
    }
  }

  async function invite(e: FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const data = await apiRequest(`/investor-network/${selected!.id}/invitations`, 'POST', { email: inviteEmail });
      setMessage(data.message);
      setInviteEmail('');
      await openOrg(selected!.id);
      setInviteLink(window.location.origin + data.link);
      void loadList();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function resend(invitation: Invitation) {
    setError('');
    setMessage('');
    try {
      const data = await apiRequest(`/investor-network/${selected!.id}/invitations/${invitation.id}/resend`, 'POST');
      setMessage(data.message);
      await openOrg(selected!.id);
      setInviteLink(window.location.origin + data.link);
      void loadList();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function deactivate() {
    if (!window.confirm(`Deactivate ${selected!.name}? Its access to all shared startups will be removed.`)) {
      return;
    }
    setError('');
    setMessage('');
    try {
      const data = await apiRequest(`/investor-network/${selected!.id}/deactivate`, 'POST');
      setMessage(data.message);
      await openOrg(selected!.id);
      void loadList();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div>
      <h2>Investor Network</h2>
      {error && <p className="error">{error}</p>}
      {message && <p className="success">{message}</p>}
      <p>
        <button type="button" onClick={startAdd}>Add organisation</button>
      </p>

      {form && (
        <form className="card" onSubmit={saveOrg}>
          <h3>{editingId ? `Edit ${form.name}` : 'Add organisation'}</h3>
          <label htmlFor="name">Organisation name</label>
          <input
            id="name"
            value={form.name}
            disabled={!!editingId}
            maxLength={150}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          {fieldErrors.name && <p className="error">{fieldErrors.name}</p>}

          <label htmlFor="orgType">Type</label>
          <select id="orgType" value={form.orgType} onChange={(e) => setForm({ ...form, orgType: e.target.value })}>
            <option value="">Select type</option>
            {lists.orgTypes.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          {fieldErrors.orgType && <p className="error">{fieldErrors.orgType}</p>}

          <label htmlFor="contactName">Contact name</label>
          <input id="contactName" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
          {fieldErrors.contactName && <p className="error">{fieldErrors.contactName}</p>}

          <label htmlFor="contactEmail">Contact email (organisation email)</label>
          <input id="contactEmail" type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
          {fieldErrors.contactEmail && <p className="error">{fieldErrors.contactEmail}</p>}

          <fieldset>
            <legend>Preferred sectors</legend>
            {lists.sectors.map((sector) => (
              <label key={sector} className="inline">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={form.sectors.includes(sector)}
                  onChange={() => setForm({ ...form, sectors: toggle(form.sectors, sector) })}
                />{' '}
                {sector}
              </label>
            ))}
          </fieldset>
          {fieldErrors.sectors && <p className="error">{fieldErrors.sectors}</p>}

          <fieldset>
            <legend>Preferred stages</legend>
            {lists.stages.map((stage) => (
              <label key={stage} className="inline">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={form.stages.includes(stage)}
                  onChange={() => setForm({ ...form, stages: toggle(form.stages, stage) })}
                />{' '}
                {stage}
              </label>
            ))}
          </fieldset>
          {fieldErrors.stages && <p className="error">{fieldErrors.stages}</p>}

          <label htmlFor="ticketMin">Ticket size from (PKR)</label>
          <input id="ticketMin" type="number" min="0" value={form.ticketMin} onChange={(e) => setForm({ ...form, ticketMin: e.target.value })} />
          <label htmlFor="ticketMax">Ticket size up to (PKR)</label>
          <input id="ticketMax" type="number" min="0" value={form.ticketMax} onChange={(e) => setForm({ ...form, ticketMax: e.target.value })} />
          {fieldErrors.ticket && <p className="error">{fieldErrors.ticket}</p>}

          <button type="submit">Save</button>{' '}
          <button type="button" className="secondary" onClick={() => setForm(null)}>Cancel</button>
        </form>
      )}

      {selected && !form && (
        <div className="card">
          <h3>
            {selected.name} <span className="muted">({selected.status})</span>
          </h3>
          <p>
            {selected.orgType} · Contact: {selected.contactName} ({selected.contactEmail})
          </p>
          <p>Sectors: {selected.sectors.join(', ')}</p>
          <p>Stages: {selected.stages.join(', ')}</p>
          <p>
            Ticket size: PKR {selected.ticketMin.toLocaleString()} to PKR {selected.ticketMax.toLocaleString()}
          </p>

          <h3>Analysts</h3>
          {analysts.length === 0 ? (
            <p className="muted">No analysts have registered yet.</p>
          ) : (
            <ul>
              {analysts.map((a) => (
                <li key={a.email}>
                  {a.full_name} ({a.email}) – {a.status === 'approved' ? 'active' : `account ${a.status}`}
                </li>
              ))}
            </ul>
          )}

          <h3>Invitations</h3>
          {invitations.length === 0 ? (
            <p className="muted">No invitations sent yet.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Status</th>
                  <th>Expires</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {invitations.map((inv) => (
                  <tr key={inv.id}>
                    <td>{inv.email}</td>
                    <td>{inv.status}</td>
                    <td>{inv.status === 'pending' || inv.status === 'expired' ? new Date(inv.expires_at).toLocaleDateString() : '-'}</td>
                    <td>
                      {inv.status === 'expired' && selected.status !== 'Inactive' && (
                        <button type="button" className="secondary" onClick={() => resend(inv)}>Resend</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {inviteLink && (
            <div className="preview">
              Email is not set up yet, so send this link to the analyst yourself (it works once and expires in 14 days):
              <p>
                <input readOnly value={inviteLink} onFocus={(e) => e.target.select()} />
              </p>
            </div>
          )}

          {selected.status !== 'Inactive' && (
            <>
              <form onSubmit={invite}>
                <label htmlFor="inviteEmail">Invite an analyst (organisation email, @{selected.contactEmail.split('@')[1]})</label>
                <input id="inviteEmail" type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} required />
                <button type="submit">Create invitation</button>
              </form>
              <p>
                <button type="button" className="secondary" onClick={() => startEdit(selected)}>Edit details</button>{' '}
                <button type="button" className="secondary" onClick={deactivate}>Deactivate</button>
              </p>
            </>
          )}
        </div>
      )}

      <div className="card">
        {organisations.length === 0 ? (
          <p className="muted">No investor organisations added yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Organisation</th>
                <th>Type</th>
                <th>Sectors</th>
                <th>Stages</th>
                <th>Ticket size (PKR)</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {organisations.map((org) => (
                <tr key={org.id}>
                  <td>{org.name}</td>
                  <td>{org.orgType}</td>
                  <td>{org.sectors.join(', ')}</td>
                  <td>{org.stages.join(', ')}</td>
                  <td>
                    {org.ticketMin.toLocaleString()} – {org.ticketMax.toLocaleString()}
                  </td>
                  <td>
                    <strong>{org.status}</strong>
                    {org.analysts > 0 && <div className="muted">{org.analysts} analyst(s)</div>}
                  </td>
                  <td>
                    <button type="button" className="secondary" onClick={() => openOrg(org.id)}>Open</button>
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

export default InvestorNetwork;
