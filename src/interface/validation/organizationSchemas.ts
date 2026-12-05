/**
 * LAYER    interface/validation
 * ROLE     Request schemas of the organization routes (task 010, contracts/openapi/organizations.yaml).
 */
import { z } from 'zod';
import { ORG_SLUG_PATTERN, ORGANIZATION_PLANS } from '../../domain/constants/organizations';
import { ORG_ROLES } from '../../domain/constants/roles';

const slug = z.string().min(3).max(50).regex(ORG_SLUG_PATTERN);
const region = z.strictObject({
  countryCode: z.string().regex(/^[A-Za-z]{2}$/),
  adminAreaCode: z.string().min(1).max(10).regex(/^(\*|[A-Za-z0-9-]+)$/),
});

export const emptyQuerySchema = z.strictObject({});
export const createOrganizationBodySchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  slug,
  plan: z.enum(ORGANIZATION_PLANS),
  regions: z.array(region).max(50).default([]),
});
export const regionsBodySchema = z.strictObject({ regions: z.array(region).max(50) });
export const slugParamsSchema = z.strictObject({ orgSlug: slug });
export const adminSlugParamsSchema = z.strictObject({ slug });
export const memberParamsSchema = z.strictObject({ orgSlug: slug, userId: z.uuid() });
export const inviteParamsSchema = z.strictObject({ orgSlug: slug, inviteId: z.uuid() });
export const memberRoleBodySchema = z.strictObject({ orgRole: z.enum(ORG_ROLES) });
export const inviteBodySchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  orgRole: z.enum(ORG_ROLES),
  locale: z.enum(['fr', 'en']),
});
export const acceptInviteBodySchema = z.strictObject({ token: z.string().length(43).regex(/^[A-Za-z0-9_-]+$/) });

export type CreateOrganizationBody = z.infer<typeof createOrganizationBodySchema>;
export type RegionsBody = z.infer<typeof regionsBodySchema>;
export type MemberRoleBody = z.infer<typeof memberRoleBodySchema>;
export type InviteBody = z.infer<typeof inviteBodySchema>;
export type AcceptInviteBody = z.infer<typeof acceptInviteBodySchema>;
