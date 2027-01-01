/**
 * Admin pages: approving accounts (UC-001) and reviewing rating disputes (UC-006).
 */
import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminUsers from '../src/pages/AdminUsers';
import AdminDisputes from '../src/pages/AdminDisputes';
import { fakeApi, fixtures, count } from './fakeApi';
import { renderPage } from './renderPage';

const pendingUser = fixtures.adminUsers.users[0];
const dispute = fixtures.adminDisputes.disputes[0];

describe('UC-001 Approve accounts page', () => {
  it('lists pending accounts', async () => {
    fakeApi({ 'GET /admin/users?status=pending': fixtures.adminUsers });
    renderPage(<AdminUsers />);
    expect(await screen.findByText(pendingUser.email)).toBeTruthy();
  });

  it('approving an account sends the decision and reloads the list', async () => {
    const calls = fakeApi({
      'GET /admin/users?status=pending': fixtures.adminUsers,
      [`POST /admin/users/${pendingUser.id}/review`]: { message: 'Account approved' },
    });
    renderPage(<AdminUsers />);
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(await screen.findByText(`Account approved: ${pendingUser.email}`)).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ decision: 'approve', reason: '' });
    await waitFor(() => expect(count(calls, 'GET /admin/users?status=pending')).toBe(2));
  });

  it('rejecting asks for a reason; cancelling the prompt sends nothing', async () => {
    const calls = fakeApi({ 'GET /admin/users?status=pending': fixtures.adminUsers });
    vi.spyOn(window, 'prompt').mockReturnValue(null);
    renderPage(<AdminUsers />);
    await userEvent.click(await screen.findByRole('button', { name: 'Reject' }));
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('rejecting with a reason sends it', async () => {
    const calls = fakeApi({
      'GET /admin/users?status=pending': fixtures.adminUsers,
      [`POST /admin/users/${pendingUser.id}/review`]: { message: 'Account rejected' },
    });
    vi.spyOn(window, 'prompt').mockReturnValue('Not a real organisation');
    renderPage(<AdminUsers />);
    await userEvent.click(await screen.findByRole('button', { name: 'Reject' }));
    expect(await screen.findByText(/Account rejected/)).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body.reason).toBe('Not a real organisation');
  });

  it('changing the filter loads approved accounts', async () => {
    const calls = fakeApi({
      'GET /admin/users?status=pending': fixtures.adminUsers,
      'GET /admin/users?status=approved': { users: [] },
    });
    renderPage(<AdminUsers />);
    await screen.findByText(pendingUser.email);
    await userEvent.selectOptions(screen.getByLabelText('Show'), 'approved');
    await waitFor(() => expect(count(calls, 'GET /admin/users?status=approved')).toBe(1));
  });

  it('shows the server error when the review fails', async () => {
    fakeApi({
      'GET /admin/users?status=pending': fixtures.adminUsers,
      [`POST /admin/users/${pendingUser.id}/review !409`]: { error: 'This account has already been reviewed' },
    });
    renderPage(<AdminUsers />);
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('This account has already been reviewed')).toBeTruthy();
  });
});

describe('UC-006 Rating disputes page (admin)', () => {
  it('shows the dispute with the founder\'s reason', async () => {
    fakeApi({ 'GET /admin/disputes': fixtures.adminDisputes });
    renderPage(<AdminDisputes />);
    expect(await screen.findByText(dispute.reason)).toBeTruthy();
  });

  it('overriding a rating sends the new rating and reason, then reloads', async () => {
    const calls = fakeApi({
      'GET /admin/disputes': fixtures.adminDisputes,
      [`POST /admin/disputes/${dispute.id}/review`]: { message: 'Rating changed' },
    });
    renderPage(<AdminDisputes />);
    await userEvent.selectOptions(await screen.findByLabelText('New rating (only for override)'), '4');
    await userEvent.type(screen.getByLabelText('Reason'), 'Checked the CV');
    await userEvent.click(screen.getByRole('button', { name: 'Override rating' }));
    expect(await screen.findByText(/Rating changed/)).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ action: 'override', newRating: '4', reason: 'Checked the CV' });
    await waitFor(() => expect(count(calls, 'GET /admin/disputes')).toBe(2));
  });

  it('keeping a rating without a reason shows the error', async () => {
    fakeApi({
      'GET /admin/disputes': fixtures.adminDisputes,
      [`POST /admin/disputes/${dispute.id}/review !400`]: { error: 'Please give a reason' },
    });
    renderPage(<AdminDisputes />);
    await userEvent.click(await screen.findByRole('button', { name: 'Keep rating' }));
    expect(await screen.findByText('Please give a reason')).toBeTruthy();
  });

  it('shows a message when there are no disputes', async () => {
    fakeApi({ 'GET /admin/disputes': { disputes: [] } });
    renderPage(<AdminDisputes />);
    expect(await screen.findByText('No disputes waiting for review.')).toBeTruthy();
  });
});
