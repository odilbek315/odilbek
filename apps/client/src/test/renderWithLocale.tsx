import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useLocale } from '@/i18n/useLocale';

/** Mirrors App.tsx: the root subscribes to the locale and builds the tree, so a switch re-renders everything. */
function Root({ tree }: { tree: () => ReactNode }) {
  useLocale();
  return <>{tree()}</>;
}

export function renderWithLocale(tree: () => ReactNode) {
  return render(<Root tree={tree} />);
}
