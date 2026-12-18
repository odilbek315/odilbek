import type { ReactNode } from 'react';
import { PageHeader } from '@/components/common/states';

/**
 * Title + domain (+ page actions) shared by the website analytics pages.
 * The period selector and realtime badge live in the app's sticky top bar.
 */
export function AnalyticsHeader({ title, domain, extra }: { title: string; domain?: string; extra?: ReactNode }) {
  return <PageHeader title={title} description={domain} actions={extra} />;
}
