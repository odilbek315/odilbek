import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader, errorMessage } from '@/components/common/states';
import { useDeleteWebsite, useUpdateWebsite, useWebsite } from '@/features/websites/api';
import { WebsiteForm } from '@/features/websites/WebsiteForm';
import { SnippetPanel } from '@/features/websites/SnippetPanel';
import { MembersCard } from './MembersCard';
import { ConfirmDelete } from './ConfirmDelete';
import { t } from '@/i18n';

/** Rendered inside WebsiteGuard, so the website is already known to exist. */
export function WebsiteSettingsPage() {
  const { websiteId = '' } = useParams();
  const navigate = useNavigate();
  const { data: website } = useWebsite(websiteId);
  const update = useUpdateWebsite(websiteId);
  const del = useDeleteWebsite(websiteId);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!website) return null;
  const isOwner = website.role === 'OWNER';

  async function confirmDelete() {
    try {
      await del.mutateAsync();
      toast.success(t('websites.delete.done'));
      setConfirmOpen(false);
      navigate('/websites', { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t('settings.title')} description={website.name} />

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.general.title')}</CardTitle>
          <CardDescription>{isOwner ? t('settings.general.body') : t('settings.readOnly')}</CardDescription>
        </CardHeader>
        <CardContent>
          <WebsiteForm
            key={website.updatedAt}
            readOnly={!isOwner}
            defaultValues={{ name: website.name, domain: website.domain, allowedDomains: website.allowedDomains }}
            submitLabel={t('common.save')}
            submittingLabel={t('common.saving')}
            onSubmit={async (input) => {
              await update.mutateAsync(input);
              toast.success(t('settings.saved'));
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('snippet.title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <SnippetPanel websiteId={website.id} />
        </CardContent>
      </Card>

      <MembersCard website={website} />

      {isOwner && (
        <Card className="border-destructive/50">
          <CardHeader>
            <CardTitle className="text-destructive">{t('settings.danger.title')}</CardTitle>
            <CardDescription>{t('settings.danger.body')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
              {t('settings.danger.delete')}
            </Button>
          </CardContent>
        </Card>
      )}

      <ConfirmDelete
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('websites.delete.confirmTitle')}
        description={t('websites.delete.confirmBody', { name: website.name })}
        actionLabel={t('websites.delete.confirmAction')}
        pending={del.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
