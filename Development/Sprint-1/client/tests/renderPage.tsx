/**
 * Shows one page inside a router, the same way App.tsx does.
 */
import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

// path: the address to open, e.g. /startups/1/memo
// pattern: the route it matches, e.g. /startups/:id/memo
export function renderPage(page: ReactElement, path = '/', pattern = path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={pattern} element={page} />
        <Route path="*" element={<p>Other page</p>} />
      </Routes>
    </MemoryRouter>
  );
}
