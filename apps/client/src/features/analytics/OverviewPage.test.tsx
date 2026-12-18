import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Overview, Realtime, Timeseries } from './api';
import { OverviewPage, lifetimeRange, shouldShowOnboarding } from './OverviewPage';

let overview: Overview;
/** Overview over the site's whole lifetime (the custom-range query). */
let lifetime: Overview;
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
    useAnalytics: (_id: string, endpoint: string, period: { period: string }) => {
      const data =
        endpoint === 'overview' && period.period === 'custom' ? lifetime : endpoint === 'overview' ? overview : endpoint === 'timeseries' ? series : endpoint === 'countries' ? { geoipEnabled: true, rows: [] } : [];
      return { data, isLoading: false, error: null, isError: false, refetch: vi.fn() };
    },
  };
});
vi.mock('@/features/websites/api', () => ({
  useWebsite: () => ({ data: { id: 'w1', name: 'Site', domain: 'site.example', createdAt: '2026-03-01T10:00:00.000Z' } }),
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

describe('lifetimeRange', () => {
  const now = new Date('2026-12-18T12:00:00Z');
  it('starts at the creation day for sites younger than a year', () => {
    expect(lifetimeRange('2026-03-01T10:00:00.000Z', now)).toEqual({ period: 'custom', from: '2026-03-01', to: '2026-12-18' });
  });
  it('is capped at 366 days for older sites', () => {
    expect(lifetimeRange('2020-01-01T00:00:00.000Z', now)).toEqual({ period: 'custom', from: '2025-12-18', to: '2026-12-18' });
  });
  it('never starts after today', () => {
    expect(lifetimeRange('2026-12-19T01:00:00.000Z', now)).toEqual({ period: 'custom', from: '2026-12-18', to: '2026-12-18' });
  });
});

describe('shouldShowOnboarding', () => {
  it('is true only when the site never had data and nobody is online', () => {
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
    lifetime = SOME;
    realtime = { activeVisitors: 0, pages: [] };
  });

  it('switches the chart metric when a stat card is selected', async () => {
    renderPage();
    const metrics = screen.getByLabelText('Key metrics');
    const visitors = within(metrics).getByRole('button', { name: 'Unique visitors' });
    const pageviews = within(metrics).getByRole('button', { name: 'Pageviews' });
    expect(visitors).toHaveAttribute('aria-pressed', 'true');
    expect(pageviews).toHaveAttribute('aria-pressed', 'false');
    // The value is announced with the toggle.
    expect(visitors).toHaveAccessibleDescription('8');
    expect(pageviews).toHaveAccessibleDescription('20');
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

  it('shows the onboarding card when the site never received data and nobody is online', async () => {
    overview = ZERO;
    lifetime = ZERO;
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Waiting for your first visit' })).toBeInTheDocument();
    expect(screen.getByLabelText('Tracking snippet')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Top pages' })).toBeNull();
  });

  it('keeps the normal layout with a note on a quiet period of an established site', async () => {
    overview = ZERO;
    lifetime = SOME;
    renderPage();
    expect(await screen.findByRole('region', { name: 'Top pages' })).toBeInTheDocument();
    expect(screen.getByText('No visits in this period.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Waiting for your first visit' })).toBeNull();
  });

  it('hides the onboarding card once a visitor is online', async () => {
    overview = ZERO;
    lifetime = ZERO;
    realtime = { activeVisitors: 1, pages: [] };
    renderPage();
    expect(await screen.findByRole('region', { name: 'Top pages' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Waiting for your first visit' })).toBeNull();
  });
});
