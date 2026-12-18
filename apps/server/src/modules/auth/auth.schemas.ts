import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const newPasswordSchema = z.string().min(8, 'at least 8 characters').max(128, 'at most 128 characters');

export const registerBody = z.object({
  email: emailSchema,
  password: newPasswordSchema,
  name: z.string().trim().min(1).max(100),
});

export const loginBody = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
