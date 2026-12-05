/**
 * LAYER    interface/validation
 * ROLE     Request schemas of the organization analytics and exports (task 011, contracts/openapi/analytics.yaml).
 * RULES    Dates are ISO calendar days (UTC midnight), `to` exclusive; the 2-year limit is a use-case rule (422).
 */
import { z } from 'zod';
import { ORG_SLUG_PATTERN } from '../../domain/constants/organizations';

const isoDay = z.iso.date().transform((value) => new Date(value));

export const analyticsQuerySchema = z.strictObject({ from: isoDay, to: isoDay, spotId: z.uuid().optional() });
export const orgSlugParamsSchema = z.strictObject({ orgSlug: z.string().min(3).max(50).regex(ORG_SLUG_PATTERN) });

export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;

/** Task 023: the advocacy report covers one calendar year (UTC). */
export const advocacyQuerySchema = z.strictObject({ year: z.coerce.number().int().min(2000).max(2100) });
export type AdvocacyQuery = z.infer<typeof advocacyQuerySchema>;
