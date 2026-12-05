/**
 * LAYER    interface/validation
 * ROLE     Request schemas of pollution photos (task 015, contracts/openapi/photos.yaml).
 */
import { z } from 'zod';

export const sessionPhotosParamsSchema = z.strictObject({ id: z.uuid() });
export const photoParamsSchema = z.strictObject({ photoId: z.uuid() });
export const emptyPhotoQuerySchema = z.strictObject({});

export type SessionPhotosParams = z.infer<typeof sessionPhotosParamsSchema>;
export type PhotoParams = z.infer<typeof photoParamsSchema>;
