import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SourcesPage } from './SourcesPage';

const calls: { endpoint: string; enabled?: boolean }[] = [];
vi.mock('./api', () => ({
  useAnalytics: (_id: string, endpoint: string, _p: unknown, _l: unknown, opts?: { enabled?: boolean }) => {
    calls.push({ endpoint, enabled: opts?.enabled });
    return { data: [], isLoading: false, error: null, refetch: vi.fn() };
  },
}));
vi.mock('@/features/websites/api', () => ({ useWebsite: () => ({ data: undefined }) }));
vi.mock('@/lib/period', () => ({ usePeriod: () => [{ period: '7d' }] }));
vi.mock('./AnalyticsHeader', () => ({ AnalyticsHeader: () => null }));

describe('SourcesPage', () => {
  it('only enables the query of the active tab', async () => {
    render(
      <MemoryRouter initialEntries={['/w/w1']}>
        <Routes>
          <Route path="/w/:websiteId" element={<SourcesPage />} />
        </Routes>
      </MemoryRouter>,
    );
    const last = (e: string) => [...calls].reverse().find((c) => c.endpoint === e)?.enabled;
    expect(last('sources')).toBe(true);
    expect(last('campaigns')).toBe(false);
    await userEvent.click(screen.getByRole('tab', { name: 'Campaigns' }));
    expect(last('sources')).toBe(false);
    expect(last('campaigns')).toBe(true);
  });
});
