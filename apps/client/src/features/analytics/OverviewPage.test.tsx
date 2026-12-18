import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Overview, Realtime, Timeseries } from './api';
import { OverviewPage, shouldShowOnboarding } from './OverviewPage';

let overview: Overview;
let realtime: Realtime;
const series: Timeseries = {
  interval: 'day',
  points: [
    { date: '2026-12-01T00:00:00.000Z', visitors: 3, visits: 4, pageviews: 9 },
    { date: '2026-12-02T00:00:00.000Z', visitors: 5, visits: 6, pageviews: 11 },
  ],
};

vi.mock('./api', async (orig) => {
  const actual = await orig<typeof import('./api')>();
  return {
    ...actual,
    fetchRealtime: () => Promise.resolve(realtime),
    useAnalytics: (_id: string, endpoint: string) => {
      const data = endpoint === 'overview' ? overview : endpoint === 'timeseries' ? series : endpoint === 'countries' ? { geoipEnabled: true, rows: [] } : [];
      return { data, isLoading: false, error: null, isError: false, refetch: vi.fn() };
    },
  };
});
vi.mock('@/features/websites/api', () => ({
  useWebsite: () => ({ data: { id: 'w1', name: 'Site', domain: 'site.example' } }),
  useSnippet: () => ({ data: { trackingId: 'pa_x', snippet: '<script defer data-site-id="pa_x"></script>' }, isLoading: false, isError: false }),
}));

const ZERO: Overview = { visitors: 0, visits: 0, pageviews: 0, bounceRate: null, avgDuration: null };
const SOME: Overview = { visitors: 8, visits: 10, pageviews: 20, bounceRate: 50, avgDuration: 30 };

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/websites/w1']}>
        <Routes>
          <Route path="/websites/:websiteId" element={<OverviewPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('shouldShowOnboarding', () => {
  it('is true only when the period has no data and nobody is online', () => {
    expect(shouldShowOnboarding(ZERO, { activeVisitors: 0, pages: [] })).toBe(true);
    expect(shouldShowOnboarding(ZERO, { activeVisitors: 2, pages: [] })).toBe(false);
    expect(shouldShowOnboarding(SOME, { activeVisitors: 0, pages: [] })).toBe(false);
    expect(shouldShowOnboarding({ ...ZERO, pageviews: 1 }, { activeVisitors: 0, pages: [] })).toBe(false);
  });
  it('is false while either query is still loading', () => {
    expect(shouldShowOnboarding(undefined, { activeVisitors: 0, pages: [] })).toBe(false);
    expect(shouldShowOnboarding(ZERO, undefined)).toBe(false);
  });
});

describe('OverviewPage', () => {
  beforeEach(() => {
    overview = SOME;
    realtime = { activeVisitors: 0, pages: [] };
  });

  it('switches the chart metric when a stat card is selected', async () => {
    renderPage();
    const metrics = screen.getByLabelText('Key metrics');
    const visitors = within(metrics).getByRole('button', { name: 'Unique visitors' });
    const pageviews = within(metrics).getByRole('button', { name: 'Pageviews' });
    expect(visitors).toHaveAttribute('aria-pressed', 'true');
    expect(pageviews).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/^Unique visitors per day/)).toBeInTheDocument();

    await userEvent.click(pageviews);
    expect(pageviews).toHaveAttribute('aria-pressed', 'true');
    expect(visitors).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/^Pageviews per day .* total 20,/)).toBeInTheDocument();

    await userEvent.click(within(metrics).getByRole('button', { name: 'Visits' }));
    expect(screen.getByText(/^Visits per day .* total 10,/)).toBeInTheDocument();
  });

  it('does not make bounce rate or duration selectable', () => {
    renderPage();
    const metrics = screen.getByLabelText('Key metrics');
    expect(within(metrics).queryByRole('button', { name: 'Bounce rate' })).toBeNull();
    expect(within(metrics).getByText('Bounce rate')).toBeInTheDocument();
  });

  it('shows the onboarding card instead of empty panels when there is no data and nobody online', async () => {
    overview = ZERO;
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Waiting for your first visit' })).toBeInTheDocument();
    expect(screen.getByLabelText('Tracking snippet')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Top pages' })).toBeNull();
  });

  it('hides the onboarding card once a visitor is online', async () => {
    overview = ZERO;
    realtime = { activeVisitors: 1, pages: [] };
    renderPage();
    expect(await screen.findByRole('region', { name: 'Top pages' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Waiting for your first visit' })).toBeNull();
  });
});
