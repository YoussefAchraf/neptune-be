/**
 * LAYER    interface/routes
 * ROLE     Public spot catalog endpoints.
 */
import { Router } from 'express';
import type { SpotController } from '../controllers/SpotController';
import { validate } from '../middlewares/validateRequestMiddleware';
import { emptySpotQuerySchema, spotParamsSchema, spotsQuerySchema } from '../validation/spotSchemas';

export function spotRoutes(controller: SpotController): Router {
  const router = Router();
  router.get('/', validate({ query: spotsQuerySchema }), (req, res) => controller.list(req, res));
  router.get('/:spotId', validate({ params: spotParamsSchema, query: emptySpotQuerySchema }), (req, res) => controller.detail(req, res));
  router.get('/:spotId/forecast', validate({ params: spotParamsSchema, query: emptySpotQuerySchema }), (req, res) => controller.forecast(req, res));
  return router;
}
