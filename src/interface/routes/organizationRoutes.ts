/**
 * LAYER    interface/routes
 * ROLE     Organization routers (task 010, contracts/openapi/organizations.yaml):
 *            /admin/organizations            POST create, GET list, PUT /:slug/regions   (super admin)
 *            /orgs/:orgSlug                  GET; /members GET, PATCH|DELETE /:userId; /invites POST, DELETE /:inviteId
 *            /org-invites                    POST /accept
 * RULES    Every /orgs route resolves the organization first (unknown slug or non-member -> 404). Limiters are
 *          created here. CSRF is enforced globally (app.ts).
 */
import { Router } from 'express';
import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../domain/errors/AppError';
import type { OrganizationController } from '../controllers/OrganizationController';
import { validate } from '../middlewares/validateRequestMiddleware';
import {
  acceptInviteBodySchema,
  adminSlugParamsSchema,
  createOrganizationBodySchema,
  emptyQuerySchema,
  inviteBodySchema,
  inviteParamsSchema,
  memberParamsSchema,
  memberRoleBodySchema,
  regionsBodySchema,
  slugParamsSchema,
} from '../validation/organizationSchemas';

const limiter = (windowMs: number, max: number): RequestHandler => rateLimit({
  windowMs, limit: max, standardHeaders: 'draft-7', legacyHeaders: false, handler: (_req, _res, next) => next(AppError.rateLimited()),
});

export function adminOrganizationRoutes(controller: OrganizationController, authenticate: RequestHandler): Router {
  const router = Router();
  const limit = limiter(60_000, 60);
  router.post('/', limit, authenticate, validate({ body: createOrganizationBodySchema }), (req, res) => controller.create(req, res));
  router.get('/', limit, authenticate, validate({ query: emptyQuerySchema }), (req, res) => controller.list(req, res));
  router.put('/:slug/regions', limit, authenticate, validate({ params: adminSlugParamsSchema, body: regionsBodySchema }), (req, res) =>
    controller.setRegions(req, res),
  );
  return router;
}

export function orgRoutes(controller: OrganizationController, authenticate: RequestHandler, resolve: RequestHandler): Router {
  const router = Router({ mergeParams: true });
  const reads = limiter(60_000, 120);
  const writes = limiter(60_000, 30);
  router.get('/:orgSlug', reads, authenticate, validate({ params: slugParamsSchema, query: emptyQuerySchema }), resolve, (req, res) => controller.get(req, res));
  router.get('/:orgSlug/members', reads, authenticate, validate({ params: slugParamsSchema, query: emptyQuerySchema }), resolve, (req, res) =>
    controller.listMembers(req, res),
  );
  router.patch('/:orgSlug/members/:userId', writes, authenticate, validate({ params: memberParamsSchema, body: memberRoleBodySchema }), resolve, (req, res) =>
    controller.changeRole(req, res),
  );
  router.delete('/:orgSlug/members/:userId', writes, authenticate, validate({ params: memberParamsSchema }), resolve, (req, res) =>
    controller.removeMember(req, res),
  );
  router.post('/:orgSlug/invites', writes, authenticate, validate({ params: slugParamsSchema, body: inviteBodySchema }), resolve, (req, res) =>
    controller.invite(req, res),
  );
  router.delete('/:orgSlug/invites/:inviteId', writes, authenticate, validate({ params: inviteParamsSchema }), resolve, (req, res) =>
    controller.revokeInvite(req, res),
  );
  return router;
}

export function orgInviteRoutes(controller: OrganizationController, authenticate: RequestHandler): Router {
  const router = Router();
  router.post('/accept', limiter(15 * 60_000, 20), authenticate, validate({ body: acceptInviteBodySchema }), (req, res) => controller.acceptInvite(req, res));
  return router;
}
