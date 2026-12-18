import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Field } from '@/components/common/Field';
import { ErrorState, errorMessage } from '@/components/common/states';
import { useAuth } from '@/lib/auth';
import { inviteSchema } from '@/features/auth/schemas';
import { useAddMember, useMembers, useRemoveMember, type Website } from '@/features/websites/api';
import { t } from '@/i18n';

export function MembersCard({ website }: { website: Website }) {
  const isOwner = website.role === 'OWNER';
  const { user } = useAuth();
  const navigate = useNavigate();
  const members = useMembers(website.id, isOwner);
  const add = useAddMember(website.id);
  const remove = useRemoveMember(website.id);
  // Keep the error itself and format at render time, so the text follows a language switch.
  const [serverError, setServerError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({ resolver: zodResolver(inviteSchema), defaultValues: { email: '' } });

  async function invite({ email }: { email: string }) {
    setServerError(null);
    try {
      await add.mutateAsync(email);
      toast.success(t('settings.members.invited'));
      reset();
    } catch (e) {
      setServerError(e);
    }
  }

  async function removeMember(userId: string, leaving: boolean) {
    try {
      await remove.mutateAsync(userId);
      toast.success(t('settings.members.removed'));
      if (leaving) navigate('/websites', { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('settings.members.title')}</CardTitle>
        <CardDescription>{t('settings.members.body')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {!isOwner ? (
          user && (
            <Button variant="outline" onClick={() => void removeMember(user.id, true)} disabled={remove.isPending}>
              {t('settings.members.leave')}
            </Button>
          )
        ) : (
          <>
            <form onSubmit={handleSubmit(invite)} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="flex-1">
                <Field label={t('settings.members.invite')} error={errors.email?.message ?? (serverError == null ? undefined : errorMessage(serverError))}>
                  <Input type="email" autoComplete="off" placeholder={t('settings.members.invitePlaceholder')} {...register('email')} />
                </Field>
              </div>
              <Button type="submit" className="sm:mt-[1.75rem]" disabled={isSubmitting}>
                {isSubmitting ? t('settings.members.inviting') : t('settings.members.inviteSubmit')}
              </Button>
            </form>

            {members.isLoading ? (
              <div className="space-y-2" aria-busy="true" aria-label={t('common.loading')}>
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : members.isError ? (
              <ErrorState title={t('settings.members.error.title')} error={members.error} onRetry={() => void members.refetch()} />
            ) : !members.data?.length ? (
              <p className="text-sm text-muted-foreground">{t('settings.members.empty')}</p>
            ) : (
              <ul className="divide-y rounded-md border">
                {members.data.map((m) => (
                  <li key={m.userId} className="flex items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {m.name}
                        {m.userId === user?.id && <span className="ml-2 text-xs font-normal text-muted-foreground">({t('common.you')})</span>}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={m.role === 'OWNER' ? 'default' : 'secondary'}>{t(`websites.role.${m.role}`)}</Badge>
                      {m.role !== 'OWNER' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('settings.members.remove', { name: m.name })}
                          disabled={remove.isPending}
                          onClick={() => void removeMember(m.userId, false)}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
