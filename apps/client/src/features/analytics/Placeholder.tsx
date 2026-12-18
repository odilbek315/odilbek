import { useParams } from 'react-router-dom';
import { Hammer } from 'lucide-react';
import { EmptyState, PageHeader } from '@/components/common/states';
import { useWebsite } from '@/features/websites/api';
import { t, type MessageKey } from '@/i18n';

/** Temporary page body. Task 7 replaces each route element in routes.tsx with the real analytics page. */
function Placeholder({ section }: { section: MessageKey }) {
  const { websiteId } = useParams();
  const { data: website } = useWebsite(websiteId);
  const name = website?.name ?? '';
  return (
    <>
      <PageHeader title={t(section)} description={website?.domain} />
      <EmptyState
        icon={<Hammer aria-hidden="true" />}
        title={t('placeholder.title')}
        description={t('placeholder.body', { section: t(section), name })}
      />
    </>
  );
}

export const OverviewPage = () => <Placeholder section="nav.overview" />;
export const PagesPage = () => <Placeholder section="nav.pages" />;
export const SourcesPage = () => <Placeholder section="nav.sources" />;
export const TechnologyPage = () => <Placeholder section="nav.technology" />;
export const GeographyPage = () => <Placeholder section="nav.geography" />;
export const GoalsPage = () => <Placeholder section="nav.goals" />;
