import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from './AppShell';

vi.mock('./Sidebar', () => ({ SidebarContent: () => <nav aria-label="Primary navigation">links</nav> }));
vi.mock('./TopBar', () => ({ TopBar: ({ menuTrigger }: { menuTrigger: ReactNode }) => <header>{menuTrigger}</header> }));

describe('AppShell mobile drawer', () => {
  it('closes on Escape and returns focus to the menu button', async () => {
    render(
      <MemoryRouter>
        <AppShell />
      </MemoryRouter>,
    );
    const trigger = screen.getByRole('button', { name: 'Open navigation menu' });
    await userEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Primary navigation' })).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger).toHaveFocus();
  });
});
