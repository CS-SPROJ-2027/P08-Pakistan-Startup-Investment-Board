/**
 * Pages that move the user to another page: logout, comparing startups (UC-015)
 * and a startup whose access was removed (UC-014).
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import App from '../src/App';
import SharedStartups from '../src/pages/SharedStartups';
import StartupDetails from '../src/pages/StartupDetails';
import { saveLogin } from '../src/auth';
import { fakeApi } from './fakeApi';
import { renderPage } from './renderPage';

const startups = {
  total: 2,
  startups: [
    { id: 1, companyName: 'KissanLink', sector: 'Agritech', stage: 'Seed', city: 'Lahore', roundAmount: 50000000, monthlyRevenue: 1200000, sharedAt: '2027-01-01T16:47:49.394Z' },
    { id: 2, companyName: 'PaySaaf', sector: 'Fintech', stage: 'Seed', city: 'Karachi', roundAmount: 50000000, monthlyRevenue: 0, sharedAt: '2027-01-01T16:47:49.400Z' },
  ],
};

describe('Logout', () => {
  it('logging out clears the saved login and opens the login page', async () => {
    saveLogin('founder-token', { id: 2, fullName: 'Ali Raza', email: 'founder1@qa.pk', role: 'founder' });
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );
    await userEvent.click(screen.getByRole('button', { name: 'Logout' }));
    expect(await screen.findByRole('heading', { name: 'Login' })).toBeTruthy();
    expect(localStorage.getItem('token')).toBeNull();
  });
});

describe('UC-015 Compare from the shared startups list', () => {
  const routes = { 'GET /startups': startups, 'GET /startups/shortlists': { shortlists: [] } };

  it('comparing needs 2 to 4 startups', async () => {
    fakeApi(routes);
    renderPage(<SharedStartups />, '/startups');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Compare KissanLink' }));
    await userEvent.click(screen.getByRole('button', { name: /Compare selected/ }));
    expect(screen.getByText('Please select 2 to 4 startups to compare')).toBeTruthy();
  });

  it('two selected startups open the comparison page', async () => {
    fakeApi(routes);
    renderPage(<SharedStartups />, '/startups');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Compare KissanLink' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Compare PaySaaf' }));
    await userEvent.click(screen.getByRole('button', { name: 'Compare selected (2)' }));
    expect(await screen.findByText('Other page')).toBeTruthy();
  });
});

describe('UC-014 Startup details page', () => {
  it('when the founder removed access, the user goes back to the list with the reason', async () => {
    fakeApi({
      'GET /startups/1 !403': { error: 'You no longer have access to this startup' },
      'GET /startups': startups,
      'GET /startups/shortlists': { shortlists: [] },
    });
    render(
      <MemoryRouter initialEntries={['/startups/1']}>
        <StartupRoutes />
      </MemoryRouter>
    );
    expect(await screen.findByText('You no longer have access to this startup')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Shared Startups' })).toBeTruthy();
  });

  it('other errors are shown on the page', async () => {
    fakeApi({ 'GET /startups/1 !500': { error: 'Something went wrong' } });
    renderPage(<StartupDetails />, '/startups/1', '/startups/:id');
    expect(await screen.findByText('Something went wrong')).toBeTruthy();
  });
});

// the details page and the list it sends the user back to
function StartupRoutes() {
  return (
    <Routes>
      <Route path="/startups" element={<SharedStartups />} />
      <Route path="/startups/:id" element={<StartupDetails />} />
    </Routes>
  );
}
