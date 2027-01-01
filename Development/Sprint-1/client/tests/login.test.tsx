/**
 * Login page, including the administrator's MFA step (UC-001, UC-022).
 */
import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Login from '../src/pages/Login';
import { fakeApi } from './fakeApi';
import { renderPage } from './renderPage';

const founder = { id: 2, fullName: 'Ali Raza', email: 'founder1@qa.pk', role: 'founder' };
const admin = { id: 1, fullName: 'Platform Administrator', email: 'admin@test.pk', role: 'admin' };

async function enterPassword(email: string) {
  await userEvent.type(screen.getByLabelText('Email'), email);
  await userEvent.type(screen.getByLabelText('Password'), 'Test@2026');
  await userEvent.click(screen.getByRole('button', { name: 'Login' }));
}

describe('Login page', () => {
  it('a founder logs in and the login is saved', async () => {
    const onLogin = vi.fn();
    fakeApi({ 'POST /auth/login': { token: 'founder-token', user: founder } });
    renderPage(<Login onLogin={onLogin} />, '/login');
    await enterPassword(founder.email);
    expect(await screen.findByText('Other page')).toBeTruthy();
    expect(onLogin).toHaveBeenCalledWith(founder);
    expect(localStorage.getItem('token')).toBe('founder-token');
  });

  it('a wrong password shows the error', async () => {
    fakeApi({ 'POST /auth/login !401': { error: 'Invalid email or password' } });
    renderPage(<Login onLogin={vi.fn()} />, '/login');
    await enterPassword(founder.email);
    expect(await screen.findByText('Invalid email or password')).toBeTruthy();
  });

  it('an admin first sees the QR code, then logs in with the 6-digit code', async () => {
    const onLogin = vi.fn();
    const calls = fakeApi({
      'POST /auth/login': { mfaToken: 'mfa-step', qrCode: 'data:image/png;base64,AAAA', secret: 'KEY123' },
      'POST /auth/mfa': { token: 'admin-token', user: admin },
    });
    renderPage(<Login onLogin={onLogin} />, '/login');
    await enterPassword(admin.email);
    expect(await screen.findByAltText('QR code for the authenticator app')).toBeTruthy();
    const codeBox = screen.getByLabelText('6-digit code from the app');
    // the code box is not selected by itself (no autoFocus)
    expect(document.activeElement).not.toBe(codeBox);
    await userEvent.type(codeBox, '12a3456');
    await userEvent.click(screen.getByRole('button', { name: 'Verify' }));
    expect(calls.find((c) => c.url === '/auth/mfa')?.body).toEqual({ mfaToken: 'mfa-step', code: '123456' });
    expect(await screen.findByText('Other page')).toBeTruthy();
    expect(onLogin).toHaveBeenCalledWith(admin);
  });

  it('a wrong code shows the error and clears the box', async () => {
    fakeApi({
      'POST /auth/login': { mfaToken: 'mfa-step' },
      'POST /auth/mfa !401': { error: 'Wrong code' },
    });
    renderPage(<Login onLogin={vi.fn()} />, '/login');
    await enterPassword(admin.email);
    await userEvent.type(await screen.findByLabelText('6-digit code from the app'), '000000');
    await userEvent.click(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByText('Wrong code')).toBeTruthy();
    expect((screen.getByLabelText('6-digit code from the app') as HTMLInputElement).value).toBe('');
  });

  it('Back returns to the email and password step', async () => {
    fakeApi({ 'POST /auth/login': { mfaToken: 'mfa-step' } });
    renderPage(<Login onLogin={vi.fn()} />, '/login');
    await enterPassword(admin.email);
    await userEvent.click(await screen.findByRole('button', { name: 'Back' }));
    expect(screen.getByLabelText('Password')).toBeTruthy();
  });

  it('shows a clear message when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    renderPage(<Login onLogin={vi.fn()} />, '/login');
    await enterPassword(founder.email);
    expect(await screen.findByText('Could not connect to the server. Is it running?')).toBeTruthy();
  });
});
