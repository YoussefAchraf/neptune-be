/**
 * LAYER    domain/constants
 * ROLE     Closed sets of business values (enums as const arrays). Mirrors contracts/domain-model.md and
 *          ADR 0007: two independent axes - the platform role on User, the org role on the membership.
 * RULES    Plain data only - no logic, no imports outside domain. The frontend mirrors public enums.
 */
export const PLATFORM_ROLES = ['waterman', 'moderator', 'super_admin'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const ORG_ROLES = ['analyst', 'admin'] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const USER_STATUSES = ['active', 'disabled'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];
