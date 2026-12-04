/**
 * LAYER    interface/routes
 * ROLE     Organization billing (task 012, contracts/openapi/billing.yaml):
 *            under /orgs:     GET /:orgSlug/billing, POST /:orgSlug/billing/checkout-session,
 *                             POST /:orgSlug/billing/portal-session
 *            under /webhooks: POST /stripe (no session, CSRF-exempt, raw body mounted in app.ts)
 * RULES    The organization is resolved first (unknown slug or non-member -> 404); admin checks in use cases.
 */
import { Router } from 'express';
import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../domain/errors/AppError';
import type { BillingController } from '../controllers/BillingController';
import { validate } from '../middlewares/validateRequestMiddleware';
import { orgSlugParamsSchema } from '../validation/analyticsSchemas';
import { checkoutBodySchema, emptyBillingBodySchema } from '../validation/billingSchemas';
import { emptyQuerySchema } from '../validation/organizationSchemas';

const limiter = (windowMs: number, max: number): RequestHandler => rateLimit({
  windowMs, limit: max, standardHeaders: 'draft-7', legacyHeaders: false, handler: (_req, _res, next) => next(AppError.rateLimited()),
});

export function billingRoutes(controller: BillingController, authenticate: RequestHandler, resolve: RequestHandler): Router {
  const router = Router();
  const reads = limiter(60_000, 120);
  const sessions = limiter(60_000, 10);
  router.get('/:orgSlug/billing', reads, authenticate, validate({ params: orgSlugParamsSchema, query: emptyQuerySchema }), resolve, (req, res) => controller.get(req, res));
  router.post('/:orgSlug/billing/checkout-session', sessions, authenticate, validate({ params: orgSlugParamsSchema, body: checkoutBodySchema }), resolve, (req, res) =>
    controller.checkout(req, res),
  );
  router.post('/:orgSlug/billing/portal-session', sessions, authenticate, validate({ params: orgSlugParamsSchema, body: emptyBillingBodySchema }), resolve, (req, res) =>
    controller.portal(req, res),
  );
  return router;
}

export function stripeWebhookRoutes(controller: BillingController): Router {
  const router = Router();
  router.post('/stripe', limiter(60_000, 600), (req, res) => controller.webhook(req, res));
  return router;
}
