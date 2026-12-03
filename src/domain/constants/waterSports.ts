/**
 * LAYER    domain/constants
 * ROLE     The water sports a waterman can practise (User.preferredSport; prefills the surf session logger).
 *          Mirrors contracts/domain-model.md "User" and auth.yaml 2.0.0.
 * RULES    Plain data only.
 */
export const WATER_SPORTS = ['surf', 'bodyboard', 'kitesurf', 'windsurf', 'sup', 'swim', 'other'] as const;
export type WaterSport = (typeof WATER_SPORTS)[number];
