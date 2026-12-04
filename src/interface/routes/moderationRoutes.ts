/**
 * LAYER    interface/routes
 * ROLE     Moderation routers (task 014, contracts/openapi/moderation.yaml):
 *            /spots                        POST suggest a spot; GET /submissions (mine)       (signed in)
 *            /moderation                   GET /scope, /spots, /surf-sessions; POST approve|reject,
 *                                          validate|reject                                   (moderator, super admin)
 *            /admin/moderators             GET list, POST (by email), PUT /:userId/regions    (super admin)
 * RULES    Limiters are created here. CSRF is enforced globally (app.ts). Roles are checked in the use cases.
 */
import { Router } from 'express';
import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../domain/errors/AppError';
import type { ModerationController } from '../controllers/ModerationController';
import { authenticatedUser } from '../middlewares/authenticateMiddleware';
import { validate } from '../middlewares/validateRequestMiddleware';
import {
  createModeratorBodySchema,
  emptyModerationBodySchema,
  emptyModerationQuerySchema,
  moderationParamsSchema,
  moderatorParamsSchema,
  moderatorRegionsBodySchema,
  sessionQueueQuerySchema,
  spotQueueQuerySchema,
  submitSpotBodySchema,
} from '../validation/moderationSchemas';

const limiter = (windowMs: number, max: number, perUser = false): RequestHandler => rateLimit({
  windowMs, limit: max, standardHeaders: 'draft-7', legacyHeaders: false,
  ...(perUser ? { keyGenerator: (_req, res) => authenticatedUser(res).userId } : {}),
  handler: (_req, _res, next) => next(AppError.rateLimited()),
});

/** Mounted on /spots BEFORE the public spot router, so /spots/submissions is not read as a spot id. */
export function spotSubmissionRoutes(controller: ModerationController, authenticate: RequestHandler): Router {
  const router = Router();
  const submissions = limiter(60 * 60_000, 10, true);
  router.post('/', authenticate, submissions, validate({ body: submitSpotBodySchema }), (req, res) => controller.submitSpot(req, res));
  router.get('/submissions', limiter(60_000, 60), authenticate, validate({ query: emptyModerationQuerySchema }), (req, res) => controller.mySubmissions(req, res));
  return router;
}

export function moderationRoutes(controller: ModerationController, authenticate: RequestHandler): Router {
  const router = Router();
  const reads = limiter(60_000, 120);
  const writes = limiter(60_000, 60);
  router.get('/scope', reads, authenticate, validate({ query: emptyModerationQuerySchema }), (req, res) => controller.scope(req, res));
  router.get('/spots', reads, authenticate, validate({ query: spotQueueQuerySchema }), (req, res) => controller.spotQueue(req, res));
  router.post('/spots/:id/approve', writes, authenticate, validate({ params: moderationParamsSchema, body: emptyModerationBodySchema }), (req, res) =>
    controller.approveSpot(req, res),
  );
  router.post('/spots/:id/reject', writes, authenticate, validate({ params: moderationParamsSchema, body: emptyModerationBodySchema }), (req, res) =>
    controller.rejectSpot(req, res),
  );
  router.get('/surf-sessions', reads, authenticate, validate({ query: sessionQueueQuerySchema }), (req, res) => controller.sessionQueue(req, res));
  router.post('/surf-sessions/:id/validate', writes, authenticate, validate({ params: moderationParamsSchema, body: emptyModerationBodySchema }), (req, res) =>
    controller.validateSession(req, res),
  );
  router.post('/surf-sessions/:id/reject', writes, authenticate, validate({ params: moderationParamsSchema, body: emptyModerationBodySchema }), (req, res) =>
    controller.rejectSession(req, res),
  );
  return router;
}

export function adminModeratorRoutes(controller: ModerationController, authenticate: RequestHandler): Router {
  const router = Router();
  const limit = limiter(60_000, 60);
  router.get('/', limit, authenticate, validate({ query: emptyModerationQuerySchema }), (req, res) => controller.listModerators(req, res));
  router.post('/', limit, authenticate, validate({ body: createModeratorBodySchema }), (req, res) => controller.createModerator(req, res));
  router.put('/:userId/regions', limit, authenticate, validate({ params: moderatorParamsSchema, body: moderatorRegionsBodySchema }), (req, res) =>
    controller.setModeratorRegions(req, res),
  );
  return router;
}
