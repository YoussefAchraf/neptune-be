/**
 * LAYER    interface/validation
 * ROLE     Request schemas of spot submissions and moderation (task 014, contracts/openapi/moderation.yaml).
 */
import { z } from 'zod';
import { SPOT_BREAK_TYPES, SPOT_SEABEDS, SPOT_STATUSES } from '../../domain/entities/Spot';

const region = z.strictObject({
  countryCode: z.string().regex(/^[A-Za-z]{2}$/),
  adminAreaCode: z.string().min(1).max(10).regex(/^(\*|[A-Za-z0-9-]+)$/),
});
const limit = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(50)).optional();
const cursor = z.string().min(1).max(256).regex(/^[A-Za-z0-9_-]+$/).optional();

export const submitSpotBodySchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  city: z.string().trim().min(1).max(100),
  countryCode: z.string().regex(/^[A-Za-z]{2}$/),
  adminAreaCode: z.string().trim().min(1).max(10).regex(/^[A-Za-z0-9-]+$/),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  timezone: z.string().min(3).max(64).regex(/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/),
  seabed: z.enum(SPOT_SEABEDS),
  breakType: z.enum(SPOT_BREAK_TYPES),
});
export const spotQueueQuerySchema = z.strictObject({ status: z.enum(SPOT_STATUSES).default('pending'), limit, cursor });
export const sessionQueueQuerySchema = z.strictObject({ reviewStatus: z.enum(['unreviewed', 'validated', 'rejected']).default('unreviewed'), limit, cursor });
export const moderationParamsSchema = z.strictObject({ id: z.uuid() });
export const moderatorParamsSchema = z.strictObject({ userId: z.uuid() });
export const moderatorRegionsBodySchema = z.strictObject({ regions: z.array(region).max(50) });
export const createModeratorBodySchema = z.strictObject({ email: z.email().max(254), regions: z.array(region).min(1).max(50) });
export const emptyModerationQuerySchema = z.strictObject({});
export const emptyModerationBodySchema = z.strictObject({}).optional();
export const moderationCursorSchema = z.strictObject({ id: z.uuid(), createdAt: z.iso.datetime().transform((time) => new Date(time)) });

export type SubmitSpotBody = z.infer<typeof submitSpotBodySchema>;
export type SpotQueueQuery = z.infer<typeof spotQueueQuerySchema>;
export type SessionQueueQuery = z.infer<typeof sessionQueueQuerySchema>;
export type ModerationParams = z.infer<typeof moderationParamsSchema>;
export type ModeratorParams = z.infer<typeof moderatorParamsSchema>;
export type ModeratorRegionsBody = z.infer<typeof moderatorRegionsBodySchema>;
export type CreateModeratorBody = z.infer<typeof createModeratorBodySchema>;
