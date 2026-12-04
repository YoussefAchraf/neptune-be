/**
 * LAYER    interface/routes
 * ROLE     Surf sessions API.
 */
import { Router } from 'express';
import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { AppError } from '../../domain/errors/AppError';
import type { SurfSessionController } from '../controllers/SurfSessionController';
import { validate } from '../middlewares/validateRequestMiddleware';
import { createSessionSchema, listSessionsSchema, sessionParamsSchema, updateSessionSchema } from '../validation/surfSessionSchemas';

export function surfSessionRoutes(controller: SurfSessionController, authenticate: RequestHandler): Router {
  const router = Router();
  const limiter = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false,
    handler: (_req, _res, next) => next(AppError.rateLimited()) });
  const emptyQuery = z.strictObject({});
  router.post('/', limiter, authenticate, validate({ query: emptyQuery, body: createSessionSchema }), (req, res) => controller.create(req, res));
  router.get('/mine', limiter, authenticate, validate({ query: listSessionsSchema }), (req, res) => controller.list(req, res));
  router.get('/mine/summary', limiter, authenticate, validate({ query: emptyQuery }), (req, res) => controller.summary(req, res));
  router.get('/:id', limiter, authenticate, validate({ query: emptyQuery, params: sessionParamsSchema }), (req, res) => controller.get(req, res));
  router.patch('/:id', limiter, authenticate, validate({ query: emptyQuery, params: sessionParamsSchema, body: updateSessionSchema }), (req, res) => controller.patch(req, res));
  return router;
}
