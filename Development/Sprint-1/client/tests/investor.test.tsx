/**
 * Investor pages: the diligence memo (UC-016).
 */
import { describe, it, expect } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Memo from '../src/pages/Memo';
import { fakeApi, fixtures, count } from './fakeApi';
import { renderPage } from './renderPage';

describe('UC-016 Diligence memo page', () => {
  const address = '/startups/1/memo';
  const route = '/startups/:id/memo';

  it('shows the memo with its sections and source links', async () => {
    fakeApi({ [`GET ${address}`]: fixtures.memo });
    renderPage(<Memo />, address, route);
    expect(await screen.findByText(`Diligence Memo: ${fixtures.memo.companyName}`)).toBeTruthy();
    for (const section of fixtures.memo.sections) {
      expect(screen.getByRole('heading', { name: section.title })).toBeTruthy();
    }
    expect(screen.getAllByRole('link').some((a) => a.getAttribute('href')?.includes('/documents/'))).toBe(true);
  });

  it('Write memo again asks the server for a new memo', async () => {
    const calls = fakeApi({ [`GET ${address}`]: fixtures.memo, [`GET ${address}?refresh=1`]: fixtures.memo });
    renderPage(<Memo />, address, route);
    await userEvent.click(await screen.findByRole('button', { name: 'Write memo again' }));
    await waitFor(() => expect(count(calls, `GET ${address}?refresh=1`)).toBe(1));
  });

  it('a startup that is not shared shows the error', async () => {
    fakeApi({ [`GET ${address} !403`]: { error: 'This startup has not been shared with your organisation' } });
    renderPage(<Memo />, address, route);
    expect(await screen.findByText('This startup has not been shared with your organisation')).toBeTruthy();
  });
});
