/**
 * LAYER    domain/constants
 * ROLE     Organizations (task 010, contracts/domain-model.md, Q-006): plans and their limits, subscription
 *          statuses, slug rule, invite lifetime.
 * RULES    Plain data only. Limits are product rules: pro 1 region / 5 seats, enterprise 10 regions / 25 seats,
 *          ngo_free all regions / 25 seats. Seats = members + pending invites.
 */
export const ORGANIZATION_PLANS = ['ngo_free', 'pro', 'enterprise'] as const;
export type OrganizationPlan = (typeof ORGANIZATION_PLANS)[number];

export const SUBSCRIPTION_STATUSES = ['none', 'trialing', 'active', 'past_due', 'canceled'] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** `regions: null` = every region (no restriction). */
export const PLAN_LIMITS: Readonly<Record<OrganizationPlan, { readonly seats: number; readonly regions: number | null }>> = {
  ngo_free: { seats: 25, regions: null },
  pro: { seats: 5, regions: 1 },
  enterprise: { seats: 25, regions: 10 },
};

export const ORG_SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const INVITE_TTL_MS = 7 * 24 * 3600 * 1000;
/** Whole country region marker (adminAreaCode). */
export const WHOLE_COUNTRY = '*';
