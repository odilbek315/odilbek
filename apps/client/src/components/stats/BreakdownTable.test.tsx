import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BreakdownTable } from './BreakdownTable';

const base = { label: 'Page', valueLabel: 'Visitors' };

describe('BreakdownTable', () => {
  it('renders rows with values', () => {
    render(<BreakdownTable {...base} rows={[{ key: 'a', label: '/a', value: 10 }, { key: 'b', label: '/b', value: 5 }]} />);
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('/a')).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(3);
  });

  it('shows the empty state', () => {
    render(<BreakdownTable {...base} rows={[]} />);
    expect(screen.getByText('No data for this period yet.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('shows a loading skeleton', () => {
    render(<BreakdownTable {...base} loading />);
    expect(screen.getByLabelText('Loading…')).toHaveAttribute('aria-busy', 'true');
  });

  it('shows error with retry', async () => {
    const onRetry = vi.fn();
    render(<BreakdownTable {...base} error={new Error('x')} onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });
});
