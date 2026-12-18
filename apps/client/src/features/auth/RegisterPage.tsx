import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/common/Field';
import { PasswordInput, PasswordStrength } from '@/components/common/PasswordInput';
import { errorMessage } from '@/components/common/states';
import { useAuth } from '@/lib/auth';
import { t } from '@/i18n';
import { AuthLayout } from './AuthLayout';
import { registerSchema, type RegisterValues } from './schemas';

export function RegisterPage() {
  const { register: signUp, status } = useAuth();
  const navigate = useNavigate();
  // Keep the error itself and format at render time, so the text follows a language switch.
  const [serverError, setServerError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    watch,
  } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema), defaultValues: { name: '', email: '', password: '' } });

  if (status === 'authenticated') return <Navigate to="/" replace />;

  async function onSubmit(values: RegisterValues) {
    setServerError(null);
    try {
      await signUp(values);
      navigate('/', { replace: true });
    } catch (e) {
      setServerError(e);
    }
  }

  return (
    <AuthLayout
      title={t('auth.register.title')}
      subtitle={t('auth.register.subtitle')}
      footer={
        <>
          {t('auth.register.haveAccount')}{' '}
          <Link to="/login" className="rounded-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {t('auth.register.loginLink')}
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {serverError != null && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {errorMessage(serverError)}
          </p>
        )}
        <Field label={t('auth.field.name')} error={errors.name?.message}>
          <Input autoComplete="name" {...register('name')} />
        </Field>
        <Field label={t('auth.field.email')} error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register('email')} />
        </Field>
        <Field label={t('auth.field.password')} hint={t('auth.field.passwordHint')} error={errors.password?.message}>
          <PasswordInput autoComplete="new-password" {...register('password')} />
        </Field>
        <PasswordStrength value={watch('password')} />
        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t('auth.register.submitting') : t('auth.register.submit')}
        </Button>
      </form>
    </AuthLayout>
  );
}
