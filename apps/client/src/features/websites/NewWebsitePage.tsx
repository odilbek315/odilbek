import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/common/states';
import { useCreateWebsite, type Website } from './api';
import { WebsiteForm } from './WebsiteForm';
import { SnippetPanel } from './SnippetPanel';
import { t } from '@/i18n';

export function NewWebsitePage() {
  const create = useCreateWebsite();
  const [created, setCreated] = useState<Website | null>(null);

  if (created) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title={t('websites.new.success.title', { name: created.name })} description={t('websites.new.success.body')} />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              {t('snippet.title')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <SnippetPanel websiteId={created.id} />
          </CardContent>
        </Card>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button asChild>
            <Link to={`/websites/${created.id}`}>{t('websites.new.goToWebsite')}</Link>
          </Button>
          <Button variant="outline" onClick={() => setCreated(null)}>
            {t('websites.new.addAnother')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t('websites.new.title')} description={t('websites.new.subtitle')} />
      <Card>
        <CardHeader className="sr-only">
          <CardTitle>{t('websites.new.title')}</CardTitle>
          <CardDescription>{t('websites.new.subtitle')}</CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <WebsiteForm
            submitLabel={t('websites.new.submit')}
            submittingLabel={t('websites.new.submitting')}
            onSubmit={async (input) => {
              const site = await create.mutateAsync(input);
              toast.success(t('websites.new.created'));
              setCreated(site);
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
