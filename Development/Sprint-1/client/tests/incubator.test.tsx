/**
 * Incubator manager pages: programs (UC-002), applications (UC-007)
 * and the investor network (UC-003).
 */
import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Programs from '../src/pages/Programs';
import ProgramFormPage from '../src/pages/ProgramForm';
import ProgramApplications from '../src/pages/ProgramApplications';
import InvestorNetwork from '../src/pages/InvestorNetwork';
import { fakeApi, fixtures, copy, count } from './fakeApi';
import { renderPage } from './renderPage';

describe('UC-002 Programs page', () => {
  const draft = fixtures.programs.programs.find((p) => p.status === 'draft')!;

  it('lists the programs', async () => {
    fakeApi({ 'GET /programs': fixtures.programs });
    renderPage(<Programs />);
    expect(await screen.findByText(draft.name)).toBeTruthy();
  });

  it('opening applications for a draft program reloads the list', async () => {
    const calls = fakeApi({
      'GET /programs': fixtures.programs,
      [`POST /programs/${draft.id}/open`]: { message: 'Applications are now open' },
    });
    renderPage(<Programs />);
    await userEvent.click(await screen.findByRole('button', { name: 'Open applications' }));
    expect(await screen.findByText('Applications are now open')).toBeTruthy();
    await waitFor(() => expect(count(calls, 'GET /programs')).toBe(2));
  });

  it('a refused open shows the error', async () => {
    fakeApi({
      'GET /programs': fixtures.programs,
      [`POST /programs/${draft.id}/open !404`]: { error: 'Program not found' },
    });
    renderPage(<Programs />);
    await userEvent.click(await screen.findByRole('button', { name: 'Open applications' }));
    expect(await screen.findByText('Program not found')).toBeTruthy();
  });
});

describe('UC-002 Create program page', () => {
  const saved = { message: 'Draft saved' };

  it('restores the unfinished program', async () => {
    fakeApi({ 'GET /programs': fixtures.programs });
    renderPage(<ProgramFormPage />);
    expect(await screen.findByText('Your unfinished program was restored.')).toBeTruthy();
    expect((screen.getByLabelText('Program name') as HTMLInputElement).value).toBe(fixtures.programs.inProgress.name);
  });

  it('leaving the page saves unsaved changes', async () => {
    const calls = fakeApi({ 'GET /programs': fixtures.programs, 'PUT /programs/draft': saved });
    const page = renderPage(<ProgramFormPage />);
    await userEvent.type(await screen.findByLabelText('Program name'), ' Cohort');
    page.unmount();
    await waitFor(() => expect(count(calls, 'PUT /programs/draft')).toBe(1));
    expect(calls.find((c) => c.method === 'PUT')?.body.name).toBe('Winter 2028 Cohort');
  });

  it('closing the tab sends the changes with keepalive', async () => {
    const calls = fakeApi({ 'GET /programs': fixtures.programs, 'PUT /programs/draft': saved });
    renderPage(<ProgramFormPage />);
    await userEvent.type(await screen.findByLabelText('Program name'), ' B');
    fireEvent(window, new Event('beforeunload'));
    expect(calls.find((c) => c.method === 'PUT')?.body.name).toBe('Winter 2028 B');
    const options = vi.mocked(fetch).mock.calls.find((c) => c[1]?.method === 'PUT')?.[1];
    expect(options?.keepalive).toBe(true);
  });

  it('autosave runs every 30 seconds and reports a failure', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      fakeApi({ 'GET /programs': fixtures.programs, 'PUT /programs/draft !500': { error: 'Server error' } });
      renderPage(<ProgramFormPage />);
      fireEvent.change(await screen.findByLabelText('Program name'), { target: { value: 'Summer 2028' } });
      await vi.advanceTimersByTimeAsync(30000);
      expect(await screen.findByText(/Could not save draft: Server error/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('saving with mistakes shows a message per field', async () => {
    fakeApi({
      'GET /programs': fixtures.programs,
      'POST /programs/draft/save !400': { error: 'Please fix the highlighted fields', fieldErrors: { intakeEnd: 'Close date must be after the open date' } },
    });
    renderPage(<ProgramFormPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Save program' }));
    expect(await screen.findByText('Close date must be after the open date')).toBeTruthy();
  });

  it('saving a valid program goes back to the programs list', async () => {
    const calls = fakeApi({ 'GET /programs': fixtures.programs, 'POST /programs/draft/save': { message: 'Program saved' } });
    renderPage(<ProgramFormPage />, '/programs/new');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Fintech' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save program' }));
    expect(await screen.findByText('Other page')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body.sectors).toEqual(['Agritech', 'Fintech']);
  });
});

describe('UC-007 Program applications page', () => {
  const route = '/programs/:id/applications';
  const address = `/programs/${fixtures.programApplications.program.id}/applications`;

  // one application still waiting for a decision
  function withNewApplication() {
    const data = copy(fixtures.programApplications);
    data.applications[1].status = 'new';
    return data;
  }

  it('lists applications with their fit score', async () => {
    fakeApi({ [`GET ${address}`]: fixtures.programApplications });
    renderPage(<ProgramApplications />, address, route);
    expect(await screen.findByText('KissanLink')).toBeTruthy();
  });

  it('changing a filter reloads the list', async () => {
    const calls = fakeApi({ [`GET ${address}`]: fixtures.programApplications });
    renderPage(<ProgramApplications />, address, route);
    await userEvent.selectOptions(await screen.findByLabelText('Sector'), 'Fintech');
    await waitFor(() => expect(calls.some((c) => c.url.includes('sector=Fintech'))).toBe(true));
  });

  it('accepting an application sends the decision and reloads', async () => {
    const data = withNewApplication();
    const app = data.applications[1];
    const calls = fakeApi({
      [`GET ${address}`]: data,
      [`POST ${address}/${app.id}/decision`]: { message: 'PaySaaf accepted' },
    });
    renderPage(<ProgramApplications />, address, route);
    const row = (await screen.findByText('PaySaaf')).closest('tr')!;
    await userEvent.click(within(row).getByRole('button', { name: 'Open' }));
    await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(await screen.findByText('PaySaaf accepted')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ status: 'accepted' });
    await waitFor(() => expect(count(calls, `GET ${address}`)).toBe(2));
  });

  it('a refused decision shows the error', async () => {
    const data = withNewApplication();
    fakeApi({
      [`GET ${address}`]: data,
      [`POST ${address}/${data.applications[1].id}/decision !409`]: { error: 'A final decision cannot be changed' },
    });
    renderPage(<ProgramApplications />, address, route);
    const row = (await screen.findByText('PaySaaf')).closest('tr')!;
    await userEvent.click(within(row).getByRole('button', { name: 'Open' }));
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(await screen.findByText('A final decision cannot be changed')).toBeTruthy();
  });
});

// fills in the Add organisation form
async function fillForm() {
  await userEvent.click(await screen.findByRole('button', { name: 'Add organisation' }));
  await userEvent.type(screen.getByLabelText('Organisation name'), 'Zayn Capital');
  await userEvent.selectOptions(screen.getByLabelText('Type'), 'Angel network');
  await userEvent.type(screen.getByLabelText('Contact name'), 'Zayn Ahmed');
  await userEvent.type(screen.getByLabelText('Contact email (organisation email)'), 'zayn@zayncapital.pk');
  await userEvent.click(screen.getByRole('checkbox', { name: 'Fintech' }));
  await userEvent.type(screen.getByLabelText('Ticket size from (PKR)'), '5000000');
  await userEvent.type(screen.getByLabelText('Ticket size up to (PKR)'), '20000000');
}

describe('UC-003 Investor network page', () => {
  const org = fixtures.investorOrg.organisation;
  const invitation = fixtures.investorOrg.invitations[0];

  // the same organisation with its invitation expired (only then can it be resent)
  function withExpiredInvitation() {
    const data = copy(fixtures.investorOrg);
    data.invitations[0].status = 'expired';
    return data;
  }

  async function openZayn() {
    const row = (await screen.findByText(org.name)).closest('tr')!;
    await userEvent.click(within(row).getByRole('button', { name: 'Open' }));
    await screen.findByText(invitation.email);
  }

  it('adding an organisation reloads the list and opens it', async () => {
    const calls = fakeApi({
      'GET /investor-network': fixtures.investorNetwork,
      'POST /investor-network': { message: 'Organisation added', id: org.id },
      [`GET /investor-network/${org.id}`]: fixtures.investorOrg,
    });
    renderPage(<InvestorNetwork />);
    await fillForm();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Organisation added')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ name: 'Zayn Capital', sectors: ['Fintech'] });
    await waitFor(() => expect(count(calls, `GET /investor-network/${org.id}`)).toBe(1));
    expect(count(calls, 'GET /investor-network')).toBe(2);
  });

  it('a duplicate name opens the existing record instead', async () => {
    const calls = fakeApi({
      'GET /investor-network': fixtures.investorNetwork,
      'POST /investor-network !409': { error: 'This organisation already exists', existing: { id: org.id } },
      [`GET /investor-network/${org.id}`]: fixtures.investorOrg,
    });
    renderPage(<InvestorNetwork />);
    await fillForm();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('This organisation already exists')).toBeTruthy();
    await waitFor(() => expect(count(calls, `GET /investor-network/${org.id}`)).toBe(1));
  });

  it('wrong details show a message per field', async () => {
    fakeApi({
      'GET /investor-network': fixtures.investorNetwork,
      'POST /investor-network !400': { error: 'Please fix the highlighted fields', fieldErrors: { contactEmail: 'Use an organisation email' } },
    });
    renderPage(<InvestorNetwork />);
    await fillForm();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Use an organisation email')).toBeTruthy();
  });

  it('editing an organisation sends the changes', async () => {
    const calls = fakeApi({
      'GET /investor-network': fixtures.investorNetwork,
      [`GET /investor-network/${org.id}`]: fixtures.investorOrg,
      [`PUT /investor-network/${org.id}`]: { message: 'Organisation updated' },
    });
    renderPage(<InvestorNetwork />);
    await openZayn();
    await userEvent.click(screen.getByRole('button', { name: 'Edit details' }));
    await userEvent.clear(screen.getByLabelText('Contact name'));
    await userEvent.type(screen.getByLabelText('Contact name'), 'Sana Ahmed');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Organisation updated')).toBeTruthy();
    expect(calls.find((c) => c.method === 'PUT')?.body.contactName).toBe('Sana Ahmed');
  });

  it('creating an invitation shows the link and reloads the list', async () => {
    const calls = fakeApi({
      'GET /investor-network': fixtures.investorNetwork,
      [`GET /investor-network/${org.id}`]: fixtures.investorOrg,
      [`POST /investor-network/${org.id}/invitations`]: { message: 'Invitation created', link: '/register?invite=abc123' },
    });
    renderPage(<InvestorNetwork />);
    await openZayn();
    await userEvent.type(screen.getByLabelText(/Invite an analyst/), 'hamza@zayncapital.pk');
    await userEvent.click(screen.getByRole('button', { name: 'Create invitation' }));
    expect(await screen.findByText('Invitation created')).toBeTruthy();
    expect(screen.getByDisplayValue(/invite=abc123/)).toBeTruthy();
    await waitFor(() => expect(count(calls, 'GET /investor-network')).toBe(2));
  });

  it('a refused invitation shows the error', async () => {
    fakeApi({
      'GET /investor-network': fixtures.investorNetwork,
      [`GET /investor-network/${org.id}`]: fixtures.investorOrg,
      [`POST /investor-network/${org.id}/invitations !400`]: { error: 'Personal email addresses are not allowed' },
    });
    renderPage(<InvestorNetwork />);
    await openZayn();
    await userEvent.type(screen.getByLabelText(/Invite an analyst/), 'analyst@gmail.com');
    await userEvent.click(screen.getByRole('button', { name: 'Create invitation' }));
    expect(await screen.findByText('Personal email addresses are not allowed')).toBeTruthy();
  });

  it('resending an invitation gives a new link and reloads the list', async () => {
    const calls = fakeApi({
      'GET /investor-network': fixtures.investorNetwork,
      [`GET /investor-network/${org.id}`]: withExpiredInvitation(),
      [`POST /investor-network/${org.id}/invitations/${invitation.id}/resend`]: { message: 'New link created', link: '/register?invite=new456' },
    });
    renderPage(<InvestorNetwork />);
    await openZayn();
    await userEvent.click(screen.getByRole('button', { name: 'Resend' }));
    expect(await screen.findByText('New link created')).toBeTruthy();
    await waitFor(() => expect(count(calls, 'GET /investor-network')).toBe(2));
  });

  it('a failed resend shows the error', async () => {
    fakeApi({
      'GET /investor-network': fixtures.investorNetwork,
      [`GET /investor-network/${org.id}`]: withExpiredInvitation(),
      [`POST /investor-network/${org.id}/invitations/${invitation.id}/resend !404`]: { error: 'Invitation not found' },
    });
    renderPage(<InvestorNetwork />);
    await openZayn();
    await userEvent.click(screen.getByRole('button', { name: 'Resend' }));
    expect(await screen.findByText('Invitation not found')).toBeTruthy();
  });

  it('deactivating asks first, then reloads the list', async () => {
    const calls = fakeApi({
      'GET /investor-network': fixtures.investorNetwork,
      [`GET /investor-network/${org.id}`]: fixtures.investorOrg,
      [`POST /investor-network/${org.id}/deactivate`]: { message: 'Organisation deactivated' },
    });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderPage(<InvestorNetwork />);
    await openZayn();
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    expect(count(calls, `POST /investor-network/${org.id}/deactivate`)).toBe(0);
    confirm.mockReturnValue(true);
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    expect(await screen.findByText('Organisation deactivated')).toBeTruthy();
    await waitFor(() => expect(count(calls, 'GET /investor-network')).toBe(2));
  });

  it('a failed deactivation shows the error', async () => {
    fakeApi({
      'GET /investor-network': fixtures.investorNetwork,
      [`GET /investor-network/${org.id}`]: fixtures.investorOrg,
      [`POST /investor-network/${org.id}/deactivate !404`]: { error: 'Organisation not found' },
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage(<InvestorNetwork />);
    await openZayn();
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    expect(await screen.findByText('Organisation not found')).toBeTruthy();
  });
});
