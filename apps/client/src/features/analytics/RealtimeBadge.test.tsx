import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RealtimeBadge, realtimeQueryOptions } from './RealtimeBadge';
import * as analyticsApi from './api';

describe('RealtimeBadge', () => {
  it('polls every 5000 ms and not in the background', () => {
    const o = realtimeQueryOptions('w1');
    expect(o.refetchInterval).toBe(5000);
    expect(o.refetchIntervalInBackground).toBe(false);
  });

  it('renders the visitor count', async () => {
    vi.spyOn(analyticsApi, 'fetchRealtime').mockResolvedValue({ activeVisitors: 3, pages: [] });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <RealtimeBadge websiteId="w1" />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('3 current visitors')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('3 current visitors');
    expect(screen.getByRole('status')).not.toHaveAttribute('aria-label');
  });
});
