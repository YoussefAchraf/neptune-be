/**
 * LAYER    interface/routes
 * ROLE     Organization analytics and exports (task 011, contracts/openapi/analytics.yaml), mounted under /orgs:
 *            GET /:orgSlug/analytics/{summary|spots|exposure-by-month|products|pollution|health}
 *            GET /:orgSlug/analytics/advocacy?year=YYYY (task 023)
 *            GET /:orgSlug/exports/surf-sessions.{csv|geojson}
 * RULES    The organization is resolved first (unknown slug or non-member -> 404). Limiters are created here.
 */
import { Router } from 'express';
import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../domain/errors/AppError';
import { ANALYTICS_SECTIONS } from '../../use-cases/analytics/queries/GetOrganizationAnalyticsUseCase';
import type { AnalyticsController } from '../controllers/AnalyticsController';
import { validate } from '../middlewares/validateRequestMiddleware';
import { advocacyQuerySchema, analyticsQuerySchema, orgSlugParamsSchema } from '../validation/analyticsSchemas';

const limiter = (windowMs: number, max: number): RequestHandler => rateLimit({
  windowMs, limit: max, standardHeaders: 'draft-7', legacyHeaders: false, handler: (_req, _res, next) => next(AppError.rateLimited()),
});

export function analyticsRoutes(controller: AnalyticsController, authenticate: RequestHandler, resolve: RequestHandler): Router {
  const router = Router();
  const reads = limiter(60_000, 240);
  const exports = limiter(60_000, 10);
  const input = validate({ params: orgSlugParamsSchema, query: analyticsQuerySchema });
  for (const section of ANALYTICS_SECTIONS) {
    router.get(`/:orgSlug/analytics/${section}`, reads, authenticate, input, resolve, controller.section(section));
  }
  router.get('/:orgSlug/analytics/advocacy', reads, authenticate, validate({ params: orgSlugParamsSchema, query: advocacyQuerySchema }), resolve, (req, res) => controller.advocacy(req, res));
  router.get('/:orgSlug/exports/surf-sessions.csv', exports, authenticate, input, resolve, controller.exportSessions('csv'));
  router.get('/:orgSlug/exports/surf-sessions.geojson', exports, authenticate, input, resolve, controller.exportSessions('geojson'));
  return router;
}
