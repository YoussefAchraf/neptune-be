/**
 * LAYER    interface/middlewares
 * ROLE     Authenticates the internal daily jobs caller (task 009): `Authorization: Bearer <JOBS_TOKEN>`.
 * RULES    Fail closed: no configured token -> every call is 401. Constant-time comparison (no timing leak).
 *          The route is CSRF-exempt (no cookie is involved, the bearer token is the proof).
 */
import { timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { AppError } from '../../domain/errors/AppError';

export function requireJobsToken(expected: string | null): RequestHandler {
  const expectedBytes = expected ? Buffer.from(expected) : null;
  return (req, _res, next) => {
    const header = req.get('Authorization') ?? '';
    const given = Buffer.from(header.startsWith('Bearer ') ? header.slice(7) : '');
    const ok = expectedBytes !== null && given.length === expectedBytes.length && timingSafeEqual(given, expectedBytes);
    next(ok ? undefined : AppError.unauthenticated('Invalid jobs token'));
  };
}
