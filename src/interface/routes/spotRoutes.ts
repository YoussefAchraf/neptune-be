/**
 * LAYER    interface/routes
 * ROLE     Public spot catalog endpoints, and the community water-quality signal (task 021).
 */
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../domain/errors/AppError';
import type { SpotController } from '../controllers/SpotController';
import { validate } from '../middlewares/validateRequestMiddleware';
import { emptySpotQuerySchema, spotParamsSchema, spotsQuerySchema } from '../validation/spotSchemas';

export function spotRoutes(controller: SpotController): Router {
  const router = Router();
  const spotRateLimit = rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(AppError.rateLimited()),
  });
  router.get('/', spotRateLimit, validate({ query: spotsQuerySchema }), (req, res) => controller.list(req, res));
  router.get('/signals', spotRateLimit, validate({ query: emptySpotQuerySchema }), (req, res) => controller.signals(req, res));
  router.get('/:spotId', spotRateLimit, validate({ params: spotParamsSchema, query: emptySpotQuerySchema }), (req, res) => controller.detail(req, res));
  router.get('/:spotId/forecast', spotRateLimit, validate({ params: spotParamsSchema, query: emptySpotQuerySchema }), (req, res) => controller.forecast(req, res));
  router.get('/:spotId/signal', spotRateLimit, validate({ params: spotParamsSchema, query: emptySpotQuerySchema }), (req, res) => controller.signal(req, res));
  return router;
}
