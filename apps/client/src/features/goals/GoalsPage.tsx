import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState, errorMessage } from '@/components/common/states';
import { ConfirmDelete } from '@/features/settings/ConfirmDelete';
import { useWebsite } from '@/features/websites/api';
import { AnalyticsHeader } from '@/features/analytics/AnalyticsHeader';
import { useAnalytics, type GoalStat } from '@/features/analytics/api';
import { formatNumber, formatPercent } from '@/lib/format';
import { usePeriod } from '@/lib/period';
import { t } from '@/i18n';
import { useDeleteGoal, useGoalDefinitions, type Goal } from './api';
import { GoalDialog } from './GoalDialog';

export function GoalsPage() {
  const id = useParams().websiteId as string;
  const { data: website } = useWebsite(id);
  const isOwner = website?.role === 'OWNER';
  const [period] = usePeriod();
  const defs = useGoalDefinitions(id);
  const stats = useAnalytics<GoalStat[]>(id, 'goals', period);
  const del = useDeleteGoal(id);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<Goal | null>(null);

  const loading = defs.isLoading || stats.isLoading;
  const error = defs.error ?? stats.error;
  const statById = new Map((stats.data ?? []).map((s) => [s.goalId, s]));
  const goals = defs.data ?? [];

  function openDialog(goal: Goal | null) {
    setEditing(goal);
    setDialogOpen(true);
  }

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await del.mutateAsync(deleting.id);
      toast.success(t('goals.deleted'));
      setDeleting(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <>
      <AnalyticsHeader
        title={t('nav.goals')}
        domain={website?.domain}
        extra={
          isOwner && (
            <Button onClick={() => openDialog(null)}>
              <Plus aria-hidden="true" />
              {t('goals.new')}
            </Button>
          )
        }
      />
      {loading ? (
        <div aria-busy="true" aria-label={t('common.loading')} className="space-y-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title={t('goals.error.title')}
          error={error}
          onRetry={() => {
            void defs.refetch();
            void stats.refetch();
          }}
        />
      ) : goals.length === 0 ? (
        <EmptyState
          icon={<Target aria-hidden="true" />}
          title={t('goals.empty')}
          description={isOwner ? t('goals.emptyBody') : t('goals.emptyViewer')}
          action={
            isOwner && (
              <Button onClick={() => openDialog(null)}>
                <Plus aria-hidden="true" />
                {t('goals.new')}
              </Button>
            )
          }
        />
      ) : (
        <div className="glass overflow-x-auto rounded-xl">
          <table className="w-full min-w-[34rem] text-sm" aria-label={t('nav.goals')}>
            <thead className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">{t('goals.col.name')}</th>
                <th scope="col" className="px-4 py-2 font-medium">{t('goals.col.type')}</th>
                <th scope="col" className="px-4 py-2 font-medium">{t('goals.col.target')}</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">{t('goals.col.conversions')}</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">{t('goals.col.rate')}</th>
                {isOwner && (
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    <span className="sr-only">{t('goals.col.actions')}</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y">
              {goals.map((g) => {
                const s = statById.get(g.id);
                return (
                  <tr key={g.id} className="transition-colors duration-150 hover:bg-foreground/[0.03]">
                    <th scope="row" className="px-4 py-3 text-left font-medium">{g.name}</th>
                    <td className="px-4 py-3">{t(`goals.type.${g.type}` as const)}</td>
                    <td className="max-w-[14rem] truncate px-4 py-3 font-mono text-xs" title={g.pathPattern ?? g.eventName ?? ''}>
                      {g.pathPattern ?? g.eventName}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatNumber(s?.conversions ?? 0)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatPercent(s?.conversionRate ?? 0)}</td>
                    {isOwner && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <Button variant="ghost" size="icon" aria-label={`${t('goals.edit')}: ${g.name}`} onClick={() => openDialog(g)}>
                            <Pencil aria-hidden="true" />
                          </Button>
                          <Button variant="ghost" size="icon" aria-label={`${t('common.delete')}: ${g.name}`} onClick={() => setDeleting(g)}>
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {isOwner && <GoalDialog websiteId={id} open={dialogOpen} goal={editing} onOpenChange={setDialogOpen} />}
      <ConfirmDelete
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t('goals.delete.title')}
        description={t('goals.delete.body', { name: deleting?.name ?? '' })}
        actionLabel={t('common.delete')}
        pending={del.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
