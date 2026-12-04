/**
 * LAYER    interface/validation
 * ROLE     Request schemas of the health check-in routes (task 009): consent, follow-up, daily jobs.
 */
import { z } from 'zod';
import { HEALTH_SYMPTOMS } from '../../domain/constants/health';

export const emptyQuerySchema = z.strictObject({});
export const healthConsentBodySchema = z.strictObject({ consentVersion: z.string().min(1).max(20) });
export const followUpParamsSchema = z.strictObject({ surfSessionId: z.uuid() });
export const followUpBodySchema = z.strictObject({ symptoms: z.array(z.enum(HEALTH_SYMPTOMS)).min(1).max(HEALTH_SYMPTOMS.length) });

export type HealthConsentBody = z.infer<typeof healthConsentBodySchema>;
export type FollowUpBody = z.infer<typeof followUpBodySchema>;
