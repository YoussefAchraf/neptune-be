/**
 * LAYER    interface/routes
 * ROLE     Validates the export request and streams the authorized CSV.
 */
import { once } from 'node:events';
import { Router } from 'express';
import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { AppError } from '../../domain/errors/AppError';
import type { ExportSessionsUseCase } from '../../use-cases/exports/queries/ExportSessionsUseCase';
import { authenticatedUser } from '../middlewares/authenticateMiddleware';
import { validate, validatedInput } from '../middlewares/validateRequestMiddleware';

const day = z.iso.date().transform((value) => new Date(value));
const query = z.strictObject({ from: day, to: day });

export function exportRoutes(useCase: ExportSessionsUseCase, authenticate: RequestHandler): Router {
  const router = Router();
  const limiter = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false,
    handler: (_req, _res, next) => next(AppError.rateLimited()) });
  router.get('/surf-sessions.csv', limiter, authenticate, validate({ query }), async (_req, res) => {
    const { from, to } = validatedInput<z.infer<typeof query>>(res, 'query');
    const chunks = useCase.execute(authenticatedUser(res), from, to);
    const abort = new AbortController();
    const close = (): void => abort.abort();
    res.once('close', close);
    try {
      for await (const chunk of chunks) {
        if (abort.signal.aborted) return;
        if (!res.headersSent) res.attachment('surf-sessions.csv').type('text/csv; charset=utf-8').set('Cache-Control', 'no-store');
        if (!res.write(chunk)) await once(res, 'drain', { signal: abort.signal });
      }
      res.end();
    } catch (error) {
      if (abort.signal.aborted) return;
      if (res.headersSent) { res.destroy(); return; }
      throw error;
    } finally {
      res.off('close', close);
    }
  });
  return router;
}
