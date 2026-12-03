/**
 * LAYER    interface/routes
 * ROLE     URL map of the auth feature (contracts/openapi/auth.yaml 2.0.0), mounted at /v1/auth.
 * RULES    Order per route: [rate limit] -> [authenticate] -> validate(...) -> controller. CSRF is global
 *          (app.ts); login is on its exempt list. refresh/logout read the refresh cookie, so they need no
 *          access token (it is usually the thing that expired).
 */
import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { AuthController } from '../controllers/AuthController';
import { validate } from '../middlewares/validateRequestMiddleware';
import { loginBodySchema } from '../validation/authSchemas';

export function authRoutes(deps: { controller: AuthController; authenticate: RequestHandler; loginRateLimit: RequestHandler }): Router {
  const router = Router();
  router.post('/login', deps.loginRateLimit, validate({ body: loginBodySchema }), (req, res) => deps.controller.login(req, res));
  router.post('/refresh', (req, res) => deps.controller.refresh(req, res));
  router.post('/logout', (req, res) => deps.controller.logout(req, res));
  router.get('/whoami', deps.authenticate, (req, res) => deps.controller.whoami(req, res));
  return router;
}
