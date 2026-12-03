/**
 * LAYER    interface/validation
 * ROLE     Request schemas of the admin export endpoints (contracts/openapi/exports.yaml).
 * RULES    Strict: unknown query parameters are rejected (422). Dates are ISO calendar days (UTC midnight).
 */
import { z } from 'zod';

const isoDay = z.iso.date().transform((value) => new Date(value));

export const exportSessionsQuerySchema = z.strictObject({ from: isoDay, to: isoDay });

export type ExportSessionsQuery = z.infer<typeof exportSessionsQuerySchema>;
