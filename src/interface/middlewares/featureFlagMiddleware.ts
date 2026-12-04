/**
 * LAYER    interface/middlewares
 * ROLE     Hides a switched-off feature: every route behind it answers 404 NOT_FOUND, exactly like an unknown
 *          route, so a client cannot tell a disabled feature from a missing one (task 009 health flag).
 */
import type { RequestHandler } from 'express';
import { AppError } from '../../domain/errors/AppError';

export function requireFeature(enabled: boolean): RequestHandler {
  return (_req, _res, next) => next(enabled ? undefined : AppError.notFound('Route'));
}
