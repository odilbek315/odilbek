import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Field } from '@/components/common/Field';
import { errorMessage } from '@/components/common/states';
import { parseDomainList, websiteFormSchema, type WebsiteFormValues } from './schemas';
import type { WebsiteInput } from './api';
import { t } from '@/i18n';

export function WebsiteForm({
  defaultValues,
  submitLabel,
  submittingLabel,
  readOnly,
  onSubmit,
}: {
  defaultValues?: Partial<WebsiteInput>;
  submitLabel: string;
  submittingLabel: string;
  readOnly?: boolean;
  onSubmit: (input: WebsiteInput) => Promise<void>;
}) {
  // Keep the error itself and format at render time, so the text follows a language switch.
  const [serverError, setServerError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<WebsiteFormValues>({
    resolver: zodResolver(websiteFormSchema),
    defaultValues: {
      name: defaultValues?.name ?? '',
      domain: defaultValues?.domain ?? '',
      allowedDomains: (defaultValues?.allowedDomains ?? []).join('\n'),
    },
  });

  async function submit(values: WebsiteFormValues) {
    setServerError(null);
    try {
      await onSubmit({ name: values.name, domain: values.domain, allowedDomains: parseDomainList(values.allowedDomains) });
    } catch (e) {
      setServerError(e);
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
      {serverError != null && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {errorMessage(serverError)}
        </p>
      )}
      <Field label={t('websites.field.name')} error={errors.name?.message}>
        <Input placeholder={t('websites.field.namePlaceholder')} disabled={readOnly} {...register('name')} />
      </Field>
      <Field label={t('websites.field.domain')} hint={t('websites.field.domainHint')} error={errors.domain?.message}>
        <Input placeholder={t('websites.field.domainPlaceholder')} autoCapitalize="none" spellCheck={false} disabled={readOnly} {...register('domain')} />
      </Field>
      <Field label={t('websites.field.allowedDomains')} hint={t('websites.field.allowedDomainsHint')} error={errors.allowedDomains?.message}>
        <Textarea rows={3} autoCapitalize="none" spellCheck={false} disabled={readOnly} {...register('allowedDomains')} />
      </Field>
      {!readOnly && (
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? submittingLabel : submitLabel}
        </Button>
      )}
    </form>
  );
}
