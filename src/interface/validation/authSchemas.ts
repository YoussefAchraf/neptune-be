/**
 * LAYER    interface/validation
 * ROLE     zod schemas for the HTTP input of the auth feature. Mirror contracts/openapi/auth.yaml 2.0.0
 *          (LoginRequest: additionalProperties false, email <= 254, password 8-128) and src/docs/authDocs.ts.
 * RULES    Shape only. The email is trimmed and lower-cased here so the lookup matches the stored form.
 */
import { z } from 'zod';

export const loginBodySchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    password: z.string().min(8).max(128),
  })
  .strict();
export type LoginBody = z.infer<typeof loginBodySchema>;
