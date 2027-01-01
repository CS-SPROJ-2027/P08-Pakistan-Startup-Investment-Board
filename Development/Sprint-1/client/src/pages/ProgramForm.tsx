/**
 * UC-002: Create Program form for Incubator Managers.
 * The form is autosaved every 30 seconds and when the manager leaves (A2),
 * and an unfinished program is loaded again on return. Weights must add up
 * to 100% (E2), and missing fields get their own message (E1).
 */
import { useEffect, useRef, useState, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest, ApiError } from '../api';

const AUTOSAVE_SECONDS = 30;

interface ProgramForm {
  name: string;
  intakeStart: string;
  intakeEnd: string;
  sectors: string[];
  stages: string[];
  weights: Record<string, number | null>;
}

// ticks or unticks a sector or stage
function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function ProgramFormPage() {
  const [form, setForm] = useState<ProgramForm | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [sectors, setSectors] = useState<string[]>([]);
  const [stages, setStages] = useState<string[]>([]);
  const [rubricVersion, setRubricVersion] = useState('');
  const [openNow, setOpenNow] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveMessage, setSaveMessage] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  // refs so the timer and page-leave handler always see the latest values
  const formRef = useRef<ProgramForm | null>(null);
  const hasChanges = useRef(false);

  useEffect(() => {
    apiRequest('/programs')
      .then((data) => {
        setCategories(data.categories);
        setSectors(data.sectors);
        setStages(data.stages);
        setRubricVersion(data.rubricVersion);

        // A2: continue the unfinished program if there is one
        const saved = data.inProgress;
        const start: ProgramForm = {
          name: saved ? saved.name : '',
          intakeStart: saved ? saved.intakeStart : '',
          intakeEnd: saved ? saved.intakeEnd : '',
          sectors: saved ? saved.sectors : [],
          stages: saved ? saved.stages : [],
          weights: saved ? saved.weights : {},
        };
        setForm(start);
        formRef.current = start;
        if (saved) {
          setSaveMessage('Your unfinished program was restored.');
        }
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  async function autosave() {
    if (!hasChanges.current || !formRef.current) {
      return;
    }
    try {
      hasChanges.current = false;
      await apiRequest('/programs/draft', 'PUT', formRef.current);
      setSaveFailed(false);
      setSaveMessage(`Draft saved at ${new Date().toLocaleTimeString()}`);
    } catch (err) {
      // E3: keep the entries and try again on the next autosave
      hasChanges.current = true;
      setSaveFailed(true);
      setSaveMessage(`Could not save draft: ${(err as Error).message}. Trying again in ${AUTOSAVE_SECONDS} seconds.`);
    }
  }

  // autosave every 30 seconds, and once more when leaving the page
  useEffect(() => {
    const timer = setInterval(autosave, AUTOSAVE_SECONDS * 1000);

    function handleTabClose() {
      if (hasChanges.current && formRef.current) {
        // keepalive lets the request finish even after the tab is closed
        // the page is closing, so nothing waits for this request
        void fetch('/api/programs/draft', {
          method: 'PUT',
          keepalive: true,
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
          body: JSON.stringify(formRef.current),
        });
      }
    }
    window.addEventListener('beforeunload', handleTabClose);

    return () => {
      clearInterval(timer);
      window.removeEventListener('beforeunload', handleTabClose);
      void autosave();
    };
  }, []);

  function updateForm(changes: Partial<ProgramForm>) {
    if (!form) return;
    const updated = { ...form, ...changes };
    setForm(updated);
    formRef.current = updated;
    hasChanges.current = true;
  }

  function setWeight(category: string, value: string) {
    updateForm({ weights: { ...form!.weights, [category]: value === '' ? null : Number(value) } });
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setSaving(true);
    try {
      const data = await apiRequest('/programs/draft/save', 'POST', { ...form, openNow });
      hasChanges.current = false;
      void navigate('/programs', { state: { notice: data.message } });
    } catch (err) {
      if (err instanceof ApiError && err.data.fieldErrors) {
        setFieldErrors(err.data.fieldErrors);
      }
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (!form) {
    return error ? <p className="error">{error}</p> : <p>Loading...</p>;
  }

  const total = categories.reduce((sum, c) => sum + (form.weights[c] || 0), 0);

  return (
    <div>
      <h2>Create Program</h2>
      {saveMessage && <p className={saveFailed ? 'error' : 'muted'}>{saveMessage}</p>}

      <form className="card" onSubmit={handleSave}>
        <label htmlFor="name">Program name</label>
        <input id="name" value={form.name} maxLength={150} onChange={(e) => updateForm({ name: e.target.value })} />
        {fieldErrors.name && <p className="error">{fieldErrors.name}</p>}

        <label htmlFor="intakeStart">Applications open on</label>
        <input id="intakeStart" type="date" value={form.intakeStart} onChange={(e) => updateForm({ intakeStart: e.target.value })} />
        {fieldErrors.intakeStart && <p className="error">{fieldErrors.intakeStart}</p>}

        <label htmlFor="intakeEnd">Applications close on</label>
        <input id="intakeEnd" type="date" value={form.intakeEnd} onChange={(e) => updateForm({ intakeEnd: e.target.value })} />
        {fieldErrors.intakeEnd && <p className="error">{fieldErrors.intakeEnd}</p>}

        <fieldset>
          <legend>Target sectors</legend>
          {sectors.map((sector) => (
            <label key={sector} className="inline">
              <input
                type="checkbox"
                className="checkbox"
                checked={form.sectors.includes(sector)}
                onChange={() => updateForm({ sectors: toggle(form.sectors, sector) })}
              />{' '}
              {sector}
            </label>
          ))}
        </fieldset>
        {fieldErrors.sectors && <p className="error">{fieldErrors.sectors}</p>}

        <fieldset>
          <legend>Target stages</legend>
          {stages.map((stage) => (
            <label key={stage} className="inline">
              <input
                type="checkbox"
                className="checkbox"
                checked={form.stages.includes(stage)}
                onChange={() => updateForm({ stages: toggle(form.stages, stage) })}
              />{' '}
              {stage}
            </label>
          ))}
        </fieldset>
        {fieldErrors.stages && <p className="error">{fieldErrors.stages}</p>}

        <h3>Criteria weights (rubric {rubricVersion})</h3>
        <p className="muted">How much each readiness category counts when ranking applications. They must add up to 100%.</p>
        <table>
          <tbody>
            {categories.map((category) => (
              <tr key={category}>
                <td>{category}</td>
                <td>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    aria-label={`${category} weight`}
                    value={form.weights[category] ?? ''}
                    onChange={(e) => setWeight(category, e.target.value)}
                  />
                </td>
                <td>%</td>
              </tr>
            ))}
            <tr>
              <td>
                <strong>Total</strong>
              </td>
              <td className={total === 100 ? 'success' : 'error'}>
                <strong>{total}%</strong>
              </td>
              <td></td>
            </tr>
          </tbody>
        </table>
        {fieldErrors.weights && <p className="error">{fieldErrors.weights}</p>}

        <h3>Applications</h3>
        <label className="inline">
          <input type="radio" className="checkbox" checked={openNow} onChange={() => setOpenNow(true)} /> Open applications now
        </label>
        <label className="inline">
          <input type="radio" className="checkbox" checked={!openNow} onChange={() => setOpenNow(false)} /> Save as draft and
          open later
        </label>

        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save program'}</button>
      </form>
    </div>
  );
}

export default ProgramFormPage;
