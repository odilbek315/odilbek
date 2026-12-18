import { z } from 'zod';
import type { MessageKey } from '@/i18n';

/** Messages are i18n keys, translated at display time by <Field> so they follow the active locale. */
const k = (key: MessageKey) => key;

const email = z.string().trim().min(1, k('validation.required')).email(k('validation.email'));
const newPassword = z.string().min(8, k('validation.passwordMin')).max(128, k('validation.passwordMax'));

export const loginSchema = z.object({
  email,
  password: z.string().min(1, k('validation.required')),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  name: z.string().trim().min(1, k('validation.required')).max(100, k('validation.nameMax')),
  email,
  password: newPassword,
});
export type RegisterValues = z.infer<typeof registerSchema>;

export const profileSchema = z.object({
  name: z.string().trim().min(1, k('validation.required')).max(100, k('validation.nameMax')),
  email,
});
export type ProfileValues = z.infer<typeof profileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, k('validation.required')),
    newPassword,
    confirmPassword: z.string().min(1, k('validation.required')),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: k('validation.passwordMismatch') });
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export const inviteSchema = z.object({ email });
