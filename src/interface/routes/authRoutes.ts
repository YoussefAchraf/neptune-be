/**
 * LAYER    interface/routes
 * ROLE     URL map of the auth feature (contracts/openapi/auth.yaml 2.0.0), mounted at /v1/auth.
 * RULES    Rate limits are declared HERE, next to the routes they protect (the global limiter in app.ts also
 *          applies): authRateLimit() on every /v1/auth route, loginRateLimit() (failed attempts) on POST /login.
 *          Order per route: [rate limit] -> [authenticate] -> validate(...) -> controller. CSRF is global
 *          (app.ts); login is on its exempt list. refresh/logout read the refresh cookie, so they need no
 *          access token (it is usually the thing that expired).
 */
import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { AuthController } from '../controllers/AuthController';
import { authRateLimit, loginRateLimit } from '../middlewares/rateLimitMiddleware';
import { validate } from '../middlewares/validateRequestMiddleware';
import { loginBodySchema } from '../validation/authSchemas';

export function authRoutes(deps: { controller: AuthController; authenticate: RequestHandler }): Router {
  const router = Router();
  router.use(authRateLimit());
  router.post('/login', loginRateLimit(), validate({ body: loginBodySchema }), (req, res) => deps.controller.login(req, res));
  router.post('/refresh', (req, res) => deps.controller.refresh(req, res));
  router.post('/logout', (req, res) => deps.controller.logout(req, res));
  router.get('/whoami', deps.authenticate, (req, res) => deps.controller.whoami(req, res));
  return router;
}
