import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { TopBar } from './TopBar';

let websiteState: { data?: { name: string }; isSuccess: boolean } = { isSuccess: false };
vi.mock('@/features/websites/api', () => ({ useWebsite: () => websiteState }));
vi.mock('@/features/analytics/api', async (orig) => ({
  ...(await orig<typeof import('@/features/analytics/api')>()),
  fetchRealtime: () => new Promise(() => {}),
}));
vi.mock('./ThemeToggle', () => ({ ThemeToggle: () => null }));
vi.mock('./UserMenu', () => ({ UserMenu: () => null }));

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="*" element={<TopBar menuTrigger={null} />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('TopBar analytics controls', () => {
  it('shows the period selector and realtime badge on analytics routes while the website is still loading', () => {
    websiteState = { isSuccess: false };
    renderAt('/websites/w1/pages');
    expect(screen.getByLabelText('Date range')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('hides them on the settings page', () => {
    websiteState = { data: { name: 'Site' }, isSuccess: true };
    renderAt('/websites/w1/settings');
    expect(screen.queryByLabelText('Date range')).toBeNull();
  });

  it('hides them outside website routes', () => {
    renderAt('/websites/new');
    expect(screen.queryByLabelText('Date range')).toBeNull();
  });
});
