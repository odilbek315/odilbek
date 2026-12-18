import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GoalDialog } from './GoalDialog';
import type { Goal } from './api';
import * as goalsApi from './api';

const goal: Goal = { id: 'g1', name: 'Signup', type: 'EVENT', pathPattern: null, eventName: 'signup' };

describe('GoalDialog edit flow', () => {
  it('submits the update with the edited name and without the type', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    vi.spyOn(goalsApi, 'useUpdateGoal').mockReturnValue({ mutateAsync } as never);
    vi.spyOn(goalsApi, 'useCreateGoal').mockReturnValue({ mutateAsync: vi.fn() } as never);
    const onOpenChange = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <GoalDialog websiteId="w1" open goal={goal} onOpenChange={onOpenChange} />
      </QueryClientProvider>,
    );
    const type = screen.getByLabelText('Type') as HTMLSelectElement;
    expect(type).toBeDisabled();
    expect(type.value).toBe('EVENT');
    const name = screen.getByLabelText('Name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Signed up');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect(mutateAsync).toHaveBeenCalledWith({ id: 'g1', body: { name: 'Signed up', eventName: 'signup' } });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
