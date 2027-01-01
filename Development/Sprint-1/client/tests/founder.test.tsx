/**
 * Founder pages: profile (UC-004), data room (UC-005), readiness (UC-006),
 * access settings (UC-010) and applying to programs (UC-007).
 */
import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StartupProfile from '../src/pages/StartupProfile';
import DataRoom from '../src/pages/DataRoom';
import Readiness from '../src/pages/Readiness';
import AccessSettings from '../src/pages/AccessSettings';
import ApplyPrograms from '../src/pages/ApplyPrograms';
import { fakeApi, fixtures, copy, count } from './fakeApi';
import { renderPage } from './renderPage';

describe('UC-004 Startup profile page', () => {
  const saved = { status: 'draft', message: 'Draft saved' };

  it('leaving the page saves unsaved changes', async () => {
    const calls = fakeApi({ 'GET /profile': fixtures.profileDraft, 'PUT /profile': saved });
    const page = renderPage(<StartupProfile />);
    await userEvent.selectOptions(await screen.findByLabelText('City'), 'Lahore');
    page.unmount();
    await waitFor(() => expect(count(calls, 'PUT /profile')).toBe(1));
    expect(calls.find((c) => c.method === 'PUT')?.body.city).toBe('Lahore');
  });

  it('leaving the page without changes sends nothing', async () => {
    const calls = fakeApi({ 'GET /profile': fixtures.profileDraft });
    const page = renderPage(<StartupProfile />);
    await screen.findByLabelText('City');
    page.unmount();
    expect(count(calls, 'PUT /profile')).toBe(0);
  });

  it('closing the tab sends the changes with keepalive', async () => {
    const calls = fakeApi({ 'GET /profile': fixtures.profileDraft, 'PUT /profile': saved });
    renderPage(<StartupProfile />);
    await userEvent.selectOptions(await screen.findByLabelText('City'), 'Karachi');
    fireEvent(window, new Event('beforeunload'));
    expect(calls.find((c) => c.method === 'PUT')?.body.city).toBe('Karachi');
    const options = vi.mocked(fetch).mock.calls.find((c) => c[1]?.method === 'PUT')?.[1];
    expect(options?.keepalive).toBe(true);
  });

  it('Save draft button saves the changes', async () => {
    fakeApi({ 'GET /profile': fixtures.profileDraft, 'PUT /profile': saved });
    renderPage(<StartupProfile />);
    await userEvent.click(await screen.findByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('All changes are already saved')).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText('City'), 'Lahore');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText(/Draft saved at/)).toBeTruthy();
  });

  it('a failed save keeps the changes and says it will try again', async () => {
    fakeApi({ 'GET /profile': fixtures.profileDraft, 'PUT /profile !500': { error: 'Server error' } });
    renderPage(<StartupProfile />);
    await userEvent.selectOptions(await screen.findByLabelText('City'), 'Lahore');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText(/Could not save draft: Server error/)).toBeTruthy();
  });

  it('submitting an incomplete profile lists the missing fields', async () => {
    fakeApi({
      'GET /profile': fixtures.profileDraft,
      'POST /profile/submit !400': { error: 'Please complete the required fields', missingFields: ['Stage', 'Round instrument'] },
    });
    renderPage(<StartupProfile />);
    await userEvent.click(await screen.findByRole('button', { name: 'Submit profile' }));
    expect(await screen.findByText('Please complete the required fields')).toBeTruthy();
    expect(screen.getByText('Round instrument')).toBeTruthy();
  });

  it('submitting a complete profile shows Ready for review', async () => {
    fakeApi({
      'GET /profile': fixtures.profile,
      'POST /profile/submit': { status: 'ready_for_review', latestVersion: 3, message: 'Profile submitted' },
    });
    renderPage(<StartupProfile />);
    await userEvent.click(await screen.findByRole('button', { name: 'Submit profile' }));
    expect(await screen.findByText('Profile submitted')).toBeTruthy();
    expect(screen.getByText(/last submitted: version 3/)).toBeTruthy();
  });
});

describe('UC-005 Data room page', () => {
  // the recorded data has one value marked Verify (burn in captable.xlsx)
  const verifyField = fixtures.documents.fields.find((f) => f.status === 'verify')!;

  it('uploading a file sends it and reloads the list', async () => {
    const calls = fakeApi({ 'GET /documents': fixtures.documents, 'POST /documents': { message: 'File uploaded' } });
    renderPage(<DataRoom />);
    await userEvent.selectOptions(await screen.findByLabelText('Document type'), 'Financial statement');
    const file = new File(['data'], 'statement.xlsx');
    await userEvent.upload(screen.getByLabelText('File (PDF, XLSX or DOCX, max 25 MB)'), file);
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));
    expect(await screen.findByText('File uploaded')).toBeTruthy();
    const sent = calls.find((c) => c.method === 'POST')?.body as FormData;
    expect(sent.get('docType')).toBe('Financial statement');
    await waitFor(() => expect(count(calls, 'GET /documents')).toBe(2));
  });

  it('upload checks: type, file and extension', async () => {
    const calls = fakeApi({ 'GET /documents': fixtures.documents });
    renderPage(<DataRoom />);
    await userEvent.click(await screen.findByRole('button', { name: 'Upload' }));
    expect(screen.getByText('Please select a document type')).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText('Document type'), 'Contract');
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));
    expect(screen.getByText('Please choose a file to upload')).toBeTruthy();
    await userEvent.upload(screen.getByLabelText('File (PDF, XLSX or DOCX, max 25 MB)'), new File(['x'], 'notes.txt'), { applyAccept: false });
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));
    expect(screen.getByText('Only PDF, XLSX or DOCX files can be uploaded')).toBeTruthy();
    expect(count(calls, 'POST /documents')).toBe(0);
  });

  it('a refused upload shows the reason and still reloads the list', async () => {
    const calls = fakeApi({
      'GET /documents': fixtures.documents,
      'POST /documents !422': { error: 'The file was quarantined' },
    });
    renderPage(<DataRoom />);
    await userEvent.selectOptions(await screen.findByLabelText('Document type'), 'Contract');
    await userEvent.upload(screen.getByLabelText('File (PDF, XLSX or DOCX, max 25 MB)'), new File(['x'], 'contract.pdf'));
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));
    expect(await screen.findByText('The file was quarantined')).toBeTruthy();
    await waitFor(() => expect(count(calls, 'GET /documents')).toBe(2));
  });

  it('confirming a Verify value sends it and reloads the list', async () => {
    const field = verifyField;
    const calls = fakeApi({
      'GET /documents': fixtures.documents,
      [`POST /documents/fields/${field.id}/confirm`]: { message: 'Value confirmed' },
    });
    renderPage(<DataRoom />);
    await userEvent.click(await screen.findByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Value confirmed')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ value: String(field.value) });
    await waitFor(() => expect(count(calls, 'GET /documents')).toBe(2));
  });

  it('a refused value shows the error', async () => {
    fakeApi({
      'GET /documents': fixtures.documents,
      [`POST /documents/fields/${verifyField.id}/confirm !400`]: { error: 'Please enter a number' },
    });
    renderPage(<DataRoom />);
    await userEvent.click(await screen.findByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Please enter a number')).toBeTruthy();
  });

  it('warns about quarantined files', async () => {
    fakeApi({ 'GET /documents': fixtures.documents });
    renderPage(<DataRoom />);
    expect(await screen.findByText(/1 file\(s\) were quarantined/)).toBeTruthy();
  });
});

// the recorded report with one consistency flag added
function withFlag() {
  const data = copy(fixtures.readiness) as any;
  data.report.flags = [{ severity: 'high', message: 'Cap table adds up to 90%', source: 'Profile', explanation: null }];
  return data;
}

describe('UC-006 Readiness page', () => {
  it('running the check reloads the report', async () => {
    const calls = fakeApi({ 'GET /readiness': fixtures.readiness, 'POST /readiness': { message: 'Readiness check finished' } });
    renderPage(<Readiness />);
    await userEvent.click(await screen.findByRole('button', { name: 'Run readiness check' }));
    expect(await screen.findByText('Readiness check finished')).toBeTruthy();
    await waitFor(() => expect(count(calls, 'GET /readiness')).toBe(2));
  });

  it('a failed check keeps the old report and shows the error', async () => {
    fakeApi({ 'GET /readiness': fixtures.readiness, 'POST /readiness !400': { error: 'Submit your profile first' } });
    renderPage(<Readiness />);
    await userEvent.click(await screen.findByRole('button', { name: 'Run readiness check' }));
    expect(await screen.findByText('Submit your profile first')).toBeTruthy();
  });

  it('saving an explanation on a flag sends it and reloads', async () => {
    const data = withFlag();
    const calls = fakeApi({
      'GET /readiness': data,
      [`POST /readiness/${data.report.id}/flags/0/explain`]: { message: 'Explanation saved' },
    });
    renderPage(<Readiness />);
    await userEvent.type(await screen.findByPlaceholderText('Add an explanation'), 'Remaining 10% is the ESOP pool');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Explanation saved')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ explanation: 'Remaining 10% is the ESOP pool' });
    await waitFor(() => expect(count(calls, 'GET /readiness')).toBe(2));
  });

  it('a refused explanation shows the error', async () => {
    const data = withFlag();
    fakeApi({
      'GET /readiness': data,
      [`POST /readiness/${data.report.id}/flags/0/explain !400`]: { error: 'Please write an explanation' },
    });
    renderPage(<Readiness />);
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Please write an explanation')).toBeTruthy();
  });

  it('disputing a rating sends the reason and reloads', async () => {
    const report = fixtures.readiness.report;
    const calls = fakeApi({
      'GET /readiness': fixtures.readiness,
      [`POST /readiness/${report.id}/dispute`]: { message: 'Dispute sent' },
    });
    renderPage(<Readiness />);
    await userEvent.click((await screen.findAllByRole('button', { name: 'Dispute' }))[0]);
    await userEvent.type(screen.getByLabelText(/Why do you disagree/), '350 accounts are cooperatives of 4,000 farmers.');
    await userEvent.click(screen.getByRole('button', { name: 'Send to admin' }));
    expect(await screen.findByText('Dispute sent')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body.category).toBe('Traction');
    await waitFor(() => expect(count(calls, 'GET /readiness')).toBe(2));
  });

  it('a refused dispute shows the error', async () => {
    const report = fixtures.readiness.report;
    fakeApi({
      'GET /readiness': fixtures.readiness,
      [`POST /readiness/${report.id}/dispute !400`]: { error: 'Please explain in at least 20 characters' },
    });
    renderPage(<Readiness />);
    await userEvent.click((await screen.findAllByRole('button', { name: 'Dispute' }))[0]);
    await userEvent.click(screen.getByRole('button', { name: 'Send to admin' }));
    expect(await screen.findByText('Please explain in at least 20 characters')).toBeTruthy();
  });
});

describe('UC-010 Access settings page', () => {
  it('sharing with an organisation sends it and reloads the page', async () => {
    const calls = fakeApi({ 'GET /access': fixtures.access, 'POST /access': { message: 'Access given to Karachi Hub' } });
    renderPage(<AccessSettings />);
    await userEvent.selectOptions(await screen.findByLabelText('Organisation'), 'Karachi Hub');
    await userEvent.click(screen.getByRole('button', { name: 'Confirm and share' }));
    expect(await screen.findByText('Access given to Karachi Hub')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ organisation: 'Karachi Hub' });
    await waitFor(() => expect(count(calls, 'GET /access')).toBe(2));
  });

  it('a refused share shows the error', async () => {
    fakeApi({ 'GET /access': fixtures.access, 'POST /access !409': { error: 'This organisation is no longer active' } });
    renderPage(<AccessSettings />);
    await userEvent.selectOptions(await screen.findByLabelText('Organisation'), 'Sarmayacar');
    await userEvent.click(screen.getByRole('button', { name: 'Confirm and share' }));
    expect(await screen.findByText('This organisation is no longer active')).toBeTruthy();
  });

  it('removing access asks first, then sends it and reloads', async () => {
    const grant = fixtures.access.grants[0];
    const calls = fakeApi({
      'GET /access': fixtures.access,
      [`POST /access/${grant.id}/revoke`]: { message: `Access removed from ${grant.organisation}` },
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage(<AccessSettings />);
    await userEvent.click((await screen.findAllByRole('button', { name: 'Revoke' }))[0]);
    expect(await screen.findByText(`Access removed from ${grant.organisation}`)).toBeTruthy();
    await waitFor(() => expect(count(calls, 'GET /access')).toBe(2));
  });

  it('cancelling the question keeps the access', async () => {
    const calls = fakeApi({ 'GET /access': fixtures.access });
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderPage(<AccessSettings />);
    await userEvent.click((await screen.findAllByRole('button', { name: 'Revoke' }))[0]);
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('a failed removal shows the error', async () => {
    const grant = fixtures.access.grants[0];
    fakeApi({
      'GET /access': fixtures.access,
      [`POST /access/${grant.id}/revoke !404`]: { error: 'Access grant not found or already revoked' },
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage(<AccessSettings />);
    await userEvent.click((await screen.findAllByRole('button', { name: 'Revoke' }))[0]);
    expect(await screen.findByText('Access grant not found or already revoked')).toBeTruthy();
  });
});

describe('UC-007 Apply to programs page', () => {
  const program = fixtures.applicationsFounder2.programs[0];

  // the founder has not applied yet
  function notApplied() {
    const data = copy(fixtures.applicationsFounder2);
    data.applications = [];
    return data;
  }

  it('applying without consent is stopped on the page', async () => {
    const calls = fakeApi({ 'GET /applications': notApplied() });
    renderPage(<ApplyPrograms />);
    await userEvent.click(await screen.findByRole('button', { name: 'Apply' }));
    expect(screen.getByText('Please agree to share your profile with the incubator before applying')).toBeTruthy();
    expect(count(calls, 'POST /applications')).toBe(0);
  });

  it('applying with consent sends it and reloads', async () => {
    const calls = fakeApi({ 'GET /applications': notApplied(), 'POST /applications': { message: 'Application sent' } });
    renderPage(<ApplyPrograms />);
    await userEvent.click(await screen.findByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('Application sent')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ programId: program.id, consent: true });
    await waitFor(() => expect(count(calls, 'GET /applications')).toBe(2));
  });

  it('a refused application shows the error', async () => {
    fakeApi({ 'GET /applications': notApplied(), 'POST /applications !409': { error: 'You have already applied' } });
    renderPage(<ApplyPrograms />);
    await userEvent.click(await screen.findByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('You have already applied')).toBeTruthy();
  });

  it('withdrawing a new application sends it and reloads', async () => {
    const data = copy(fixtures.applicationsFounder2);
    data.applications[0].status = 'new';
    const app = data.applications[0];
    const calls = fakeApi({
      'GET /applications': data,
      [`POST /applications/${app.id}/withdraw`]: { message: 'Application withdrawn' },
    });
    renderPage(<ApplyPrograms />);
    await userEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
    expect(await screen.findByText('Application withdrawn')).toBeTruthy();
    await waitFor(() => expect(count(calls, 'GET /applications')).toBe(2));
  });

  it('a refused withdrawal shows the error', async () => {
    const data = copy(fixtures.applicationsFounder2);
    data.applications[0].status = 'new';
    fakeApi({
      'GET /applications': data,
      [`POST /applications/${data.applications[0].id}/withdraw !409`]: { error: 'A decision has already been made' },
    });
    renderPage(<ApplyPrograms />);
    await userEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
    expect(await screen.findByText('A decision has already been made')).toBeTruthy();
  });
});
