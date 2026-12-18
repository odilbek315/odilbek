import { z } from 'zod';
import { t } from '@/i18n';

const email = z.string().trim().min(1, t('validation.required')).email(t('validation.email'));
const newPassword = z.string().min(8, t('validation.passwordMin')).max(128, t('validation.passwordMax'));

export const loginSchema = z.object({
  email,
  password: z.string().min(1, t('validation.required')),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  name: z.string().trim().min(1, t('validation.required')).max(100, t('validation.nameMax')),
  email,
  password: newPassword,
});
export type RegisterValues = z.infer<typeof registerSchema>;

export const profileSchema = z.object({
  name: z.string().trim().min(1, t('validation.required')).max(100, t('validation.nameMax')),
  email,
});
export type ProfileValues = z.infer<typeof profileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, t('validation.required')),
    newPassword,
    confirmPassword: z.string().min(1, t('validation.required')),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: t('validation.passwordMismatch') });
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export const inviteSchema = z.object({ email });
