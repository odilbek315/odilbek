import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/common/Field';
import { PageHeader, errorMessage } from '@/components/common/states';
import { ConfirmDelete } from '@/features/settings/ConfirmDelete';
import { apiFetch } from '@/lib/api';
import { useAuth, type User } from '@/lib/auth';
import {
  changePasswordSchema,
  profileSchema,
  type ChangePasswordValues,
  type ProfileValues,
} from '@/features/auth/schemas';
import { t } from '@/i18n';

function ServerError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {message}
    </p>
  );
}

function DetailsCard() {
  const { user, setUser } = useAuth();
  // Keep the error itself and format at render time, so the text follows a language switch.
  const [serverError, setServerError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProfileValues>({ resolver: zodResolver(profileSchema), defaultValues: { name: user?.name ?? '', email: user?.email ?? '' } });

  async function onSubmit(values: ProfileValues) {
    setServerError(null);
    try {
      const updated = await apiFetch<User>('/api/users/me', { method: 'PATCH', body: values });
      setUser(updated);
      toast.success(t('profile.details.saved'));
    } catch (e) {
      setServerError(e);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('profile.details.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <ServerError message={serverError == null ? null : errorMessage(serverError)} />
          <Field label={t('auth.field.name')} error={errors.name?.message}>
            <Input autoComplete="name" {...register('name')} />
          </Field>
          <Field label={t('auth.field.email')} error={errors.email?.message}>
            <Input type="email" autoComplete="email" {...register('email')} />
          </Field>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? t('common.saving') : t('common.save')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function PasswordCard() {
  // Keep the error itself and format at render time, so the text follows a language switch.
  const [serverError, setServerError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  async function onSubmit(values: ChangePasswordValues) {
    setServerError(null);
    try {
      await apiFetch('/api/users/me/password', {
        method: 'POST',
        body: { currentPassword: values.currentPassword, newPassword: values.newPassword },
      });
      toast.success(t('profile.password.changed'));
      reset();
    } catch (e) {
      setServerError(e);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('profile.password.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <ServerError message={serverError == null ? null : errorMessage(serverError)} />
          <Field label={t('profile.password.current')} error={errors.currentPassword?.message}>
            <Input type="password" autoComplete="current-password" {...register('currentPassword')} />
          </Field>
          <Field label={t('profile.password.new')} hint={t('auth.field.passwordHint')} error={errors.newPassword?.message}>
            <Input type="password" autoComplete="new-password" {...register('newPassword')} />
          </Field>
          <Field label={t('profile.password.confirm')} error={errors.confirmPassword?.message}>
            <Input type="password" autoComplete="new-password" {...register('confirmPassword')} />
          </Field>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? t('common.saving') : t('profile.password.submit')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function DeleteAccountCard() {
  const { clearSession } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      await apiFetch('/api/users/me', { method: 'DELETE', body: { password } });
      toast.success(t('profile.delete.done'));
      clearSession();
      navigate('/login', { replace: true });
    } catch (e) {
      setError(e);
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="border-destructive/50">
      <CardHeader>
        <CardTitle className="text-destructive">{t('profile.delete.title')}</CardTitle>
        <CardDescription>{t('profile.delete.body')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="destructive" onClick={() => setOpen(true)}>
          {t('profile.delete.action')}
        </Button>
        <ConfirmDelete
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) {
              setPassword('');
              setError(null);
            }
          }}
          title={t('profile.delete.confirmTitle')}
          description={t('profile.delete.confirmBody')}
          actionLabel={t('profile.delete.action')}
          pending={pending}
          disabled={password.length === 0}
          onConfirm={() => void confirm()}
        >
          <Field label={t('auth.field.password')} error={error == null ? undefined : errorMessage(error)}>
            <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
        </ConfirmDelete>
      </CardContent>
    </Card>
  );
}

export function ProfilePage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t('profile.title')} description={t('profile.subtitle')} />
      <DetailsCard />
      <PasswordCard />
      <DeleteAccountCard />
    </div>
  );
}
