import { z } from 'zod';
import { emailSchema, newPasswordSchema } from '../auth/auth.schemas';

export const updateMeBody = z
  .object({ name: z.string().trim().min(1).max(100).optional(), email: emailSchema.optional() })
  .refine((v) => v.name !== undefined || v.email !== undefined, { message: 'Provide name or email' });

export const changePasswordBody = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: newPasswordSchema,
});

export const deleteMeBody = z.object({ password: z.string().min(1).max(128) });
