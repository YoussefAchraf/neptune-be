/**
 * LAYER    interface/validation
 * ROLE     Validates spots.yaml path and query parameters.
 */
import { z } from 'zod';

const bbox = z.string().regex(/^-?\d{1,3}(\.\d+)?,-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?,-?\d{1,2}(\.\d+)?$/)
  .transform((value) => {
    const [minLng, minLat, maxLng, maxLat] = value.split(',').map(Number) as [number, number, number, number];
    return { minLng, minLat, maxLng, maxLat };
  })
  .refine(({ minLng, minLat, maxLng, maxLat }) => minLng >= -180 && maxLng <= 180 && minLat >= -90 && maxLat <= 90 && minLng <= maxLng && minLat <= maxLat);

export const spotsQuerySchema = z.strictObject({
  bbox: bbox.optional(),
  q: z.string().trim().min(2).max(60).optional(),
  limit: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(500)).optional(),
}).refine(({ bbox, q }) => (bbox === undefined) !== (q === undefined), { path: ['bbox'], message: 'Provide either bbox or q' });

export const spotParamsSchema = z.strictObject({ spotId: z.uuid() });
export const emptySpotQuerySchema = z.strictObject({});
export type SpotsQuery = z.infer<typeof spotsQuerySchema>;
export type SpotParams = z.infer<typeof spotParamsSchema>;
