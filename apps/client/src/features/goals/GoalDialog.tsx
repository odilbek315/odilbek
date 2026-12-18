import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/common/Field';
import { errorMessage } from '@/components/common/states';
import { t } from '@/i18n';
import { useCreateGoal, useUpdateGoal, type Goal } from './api';
import { goalBody, goalFormSchema, type GoalFormValues } from './schemas';

const EMPTY: GoalFormValues = { name: '', type: 'PAGEVIEW', pathPattern: '/', eventName: '' };

function toValues(goal: Goal | null): GoalFormValues {
  return goal
    ? { name: goal.name, type: goal.type, pathPattern: goal.pathPattern ?? '/', eventName: goal.eventName ?? '' }
    : EMPTY;
}

/** Create (goal = null) or edit a goal. The goal type cannot be changed after creation, as on the server. */
export function GoalDialog({ websiteId, open, goal, onOpenChange }: { websiteId: string; open: boolean; goal: Goal | null; onOpenChange: (o: boolean) => void }) {
  const create = useCreateGoal(websiteId);
  const update = useUpdateGoal(websiteId);
  // Keep the error itself and format at render time, so the text follows a language switch.
  const [serverError, setServerError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<GoalFormValues>({ resolver: zodResolver(goalFormSchema), defaultValues: toValues(goal) });
  const type = watch('type');

  useEffect(() => {
    if (open) {
      reset(toValues(goal));
      setServerError(null);
    }
  }, [open, goal, reset]);

  async function onSubmit(values: GoalFormValues) {
    setServerError(null);
    try {
      if (goal) {
        await update.mutateAsync({ id: goal.id, body: goalBody(values, false) });
        toast.success(t('goals.updated'));
      } else {
        await create.mutateAsync(goalBody(values, true));
        toast.success(t('goals.created'));
      }
      onOpenChange(false);
    } catch (e) {
      setServerError(e);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{goal ? t('goals.edit') : t('goals.new')}</DialogTitle>
          <DialogDescription>{t('goals.subtitle')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <Field label={t('goals.field.name')} error={errors.name?.message}>
            <Input autoComplete="off" maxLength={64} {...register('name')} />
          </Field>
          <Field label={t('goals.field.type')}>
            <select
              disabled={!!goal}
              {...register('type')}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="PAGEVIEW">{t('goals.type.PAGEVIEW')}</option>
              <option value="EVENT">{t('goals.type.EVENT')}</option>
            </select>
          </Field>
          {type === 'PAGEVIEW' ? (
            <Field label={t('goals.field.pathPattern')} hint={t('goals.field.pathHint')} error={errors.pathPattern?.message}>
              <Input autoComplete="off" spellCheck={false} {...register('pathPattern')} />
            </Field>
          ) : (
            <Field label={t('goals.field.eventName')} error={errors.eventName?.message}>
              <Input autoComplete="off" spellCheck={false} maxLength={64} {...register('eventName')} />
            </Field>
          )}
          {serverError != null && (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(serverError)}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t('common.saving') : t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
