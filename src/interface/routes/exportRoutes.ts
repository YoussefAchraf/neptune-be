/**
 * LAYER    interface/routes
 * ROLE     Admin export endpoints (super admin only - enforced in the use case).
 * RULES    The limiter is created in this file (CodeQL js/missing-rate-limiting): 10 exports per minute per IP.
 */
import { Router } from 'express';
import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../domain/errors/AppError';
import type { ExportController } from '../controllers/ExportController';
import { validate } from '../middlewares/validateRequestMiddleware';
import { exportSessionsQuerySchema } from '../validation/exportSchemas';

export function exportRoutes(controller: ExportController, authenticate: RequestHandler): Router {
  const router = Router();
  const limiter = rateLimit({
    windowMs: 60_000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(AppError.rateLimited()),
  });
  router.get('/surf-sessions.csv', limiter, authenticate, validate({ query: exportSessionsQuerySchema }), (req, res) =>
    controller.surfSessionsCsv(req, res),
  );
  return router;
}
