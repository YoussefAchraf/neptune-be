/**
 * LAYER    interface/validation
 * ROLE     Surf sessions API.
 */
import { z } from 'zod';
import { POLLUTION_LEVELS, POLLUTION_TYPES, PRODUCTS } from '../../domain/entities/SurfSession';

const count = z.number().int().min(0).max(10000).nullable();
const time = z.string().regex(/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/);
const write = z.strictObject({ spotId: z.uuid(), date: z.iso.date(), startTime: time, endTime: time,
  swimmersCount: count.optional(), watermenCount: count.optional(), fishingBoatsCount: count.optional(),
  leisureBoatsCount: count.optional(), sailingBoatsCount: count.optional(), productsUsed: z.array(z.enum(PRODUCTS)).max(PRODUCTS.length),
  productsOther: z.string().max(100).nullable().optional(), pollutionLevel: z.enum(POLLUTION_LEVELS),
  pollutionTypes: z.array(z.enum(POLLUTION_TYPES)).max(POLLUTION_TYPES.length), notes: z.string().max(500).nullable().optional(),
});
export const createSessionSchema = write.transform((body) => ({ ...body, swimmersCount: body.swimmersCount ?? null,
  watermenCount: body.watermenCount ?? null, fishingBoatsCount: body.fishingBoatsCount ?? null,
  leisureBoatsCount: body.leisureBoatsCount ?? null, sailingBoatsCount: body.sailingBoatsCount ?? null,
  productsOther: body.productsOther ?? null, notes: body.notes ?? null }));
export const updateSessionSchema = write.partial().refine((body) => Object.keys(body).length > 0);
export const sessionParamsSchema = z.strictObject({ id: z.uuid() });
export const listSessionsSchema = z.strictObject({
  cursor: z.string().min(1).max(256).regex(/^[A-Za-z0-9_-]+$/).optional(),
  limit: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(50)).optional(),
});
export const cursorSchema = z.strictObject({ id: z.uuid(), startedAt: z.iso.datetime().transform((time) => new Date(time)) });
