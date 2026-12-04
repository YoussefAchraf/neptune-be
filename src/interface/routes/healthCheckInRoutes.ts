/**
 * LAYER    interface/routes
 * ROLE     Health check-in routers (task 009, contracts/openapi/health.yaml + account.yaml health-consent):
 *            /features                      GET  public flags
 *            /account/health-consent        PUT  grant, DELETE withdraw
 *            /health-follow-ups             GET  /pending, PUT /:surfSessionId
 *            /internal/jobs                 POST /daily (Bearer JOBS_TOKEN, CSRF-exempt)
 * RULES    Every health route answers 404 when HEALTH_FEATURES_ENABLED is false (requireFeature runs first).
 *          Rate limiters are created here (one per router). CSRF is enforced globally (app.ts).
 */
import { Router } from 'express';
import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../domain/errors/AppError';
import type { HealthCheckInController } from '../controllers/HealthCheckInController';
import { requireFeature } from '../middlewares/featureFlagMiddleware';
import { requireJobsToken } from '../middlewares/jobsTokenMiddleware';
import { validate } from '../middlewares/validateRequestMiddleware';
import { emptyQuerySchema, followUpBodySchema, followUpParamsSchema, healthConsentBodySchema } from '../validation/healthSchemas';

const limiter = (windowMs: number, max: number): RequestHandler => rateLimit({
  windowMs, limit: max, standardHeaders: 'draft-7', legacyHeaders: false, handler: (_req, _res, next) => next(AppError.rateLimited()),
});

export function featureRoutes(controller: HealthCheckInController): Router {
  const router = Router();
  router.get('/', limiter(60_000, 120), validate({ query: emptyQuerySchema }), (req, res) => controller.listFeatures(req, res));
  return router;
}

export function healthConsentRoutes(controller: HealthCheckInController, authenticate: RequestHandler, healthEnabled: boolean): Router {
  const router = Router();
  const perIp = limiter(60 * 60_000, 30);
  router.put('/', requireFeature(healthEnabled), perIp, authenticate, validate({ query: emptyQuerySchema, body: healthConsentBodySchema }),
    (req, res) => controller.grantConsent(req, res));
  router.delete('/', requireFeature(healthEnabled), perIp, authenticate, validate({ query: emptyQuerySchema }),
    (req, res) => controller.withdrawConsent(req, res));
  return router;
}

export function healthFollowUpRoutes(controller: HealthCheckInController, authenticate: RequestHandler, healthEnabled: boolean): Router {
  const router = Router();
  const perMinute = limiter(60_000, 60);
  router.get('/pending', requireFeature(healthEnabled), perMinute, authenticate, validate({ query: emptyQuerySchema }),
    (req, res) => controller.pending(req, res));
  router.put('/:surfSessionId', requireFeature(healthEnabled), perMinute, authenticate,
    validate({ query: emptyQuerySchema, params: followUpParamsSchema, body: followUpBodySchema }), (req, res) => controller.submit(req, res));
  return router;
}

export function jobsRoutes(controller: HealthCheckInController, jobsToken: string | null): Router {
  const router = Router();
  router.post('/daily', limiter(60 * 60_000, 10), requireJobsToken(jobsToken), validate({ query: emptyQuerySchema }),
    (req, res) => controller.runDailyJobs(req, res));
  return router;
}
