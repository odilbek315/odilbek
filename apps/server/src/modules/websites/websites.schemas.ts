import { z } from 'zod';
import { emailSchema } from '../auth/auth.schemas';
import { allowedDomainsSchema, domainSchema } from './domain';

const nameSchema = z.string().trim().min(1).max(100);

export const createWebsiteBody = z.object({
  name: nameSchema,
  domain: domainSchema,
  allowedDomains: allowedDomainsSchema.default([]),
});

export const updateWebsiteBody = z
  .object({ name: nameSchema.optional(), domain: domainSchema.optional(), allowedDomains: allowedDomainsSchema.optional() })
  .strict()
  .refine((v) => v.name !== undefined || v.domain !== undefined || v.allowedDomains !== undefined, {
    message: 'Provide at least one field',
  });

export const websiteParams = z.object({ websiteId: z.string().min(1).max(64) });

export const addMemberBody = z.object({
  email: emailSchema,
  // Only VIEWER can be invited; OWNER is rejected.
  role: z.literal('VIEWER').default('VIEWER'),
});

export const memberParams = z.object({ websiteId: z.string().min(1).max(64), userId: z.string().min(1).max(64) });
