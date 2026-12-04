/**
 * LAYER    interface/routes
 * ROLE     Account HTTP endpoints and their rate limits.
 * RULES    Validate email before applying the shared email limit. Global middleware enforces CSRF.
 */
import { Router } from 'express';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../domain/errors/AppError';
import type { AccountController } from '../controllers/AccountController';
import { authenticatedUser } from '../middlewares/authenticateMiddleware';
import { validate, validatedInput } from '../middlewares/validateRequestMiddleware';
import { accountDeletionBodySchema, changePasswordBodySchema, confirmPasswordResetBodySchema, emailRequestBodySchema, registerBodySchema, tokenBodySchema, updateProfileBodySchema } from '../validation/accountSchemas';
import type { EmailRequestBody } from '../validation/accountSchemas';
import { emptyQuerySchema } from '../validation/organizationSchemas';

export function accountRoutes({ controller, authenticate }: { controller: AccountController; authenticate: RequestHandler }): Router {
  const router = Router();
  const options = {
    windowMs: 60 * 60 * 1000,
    standardHeaders: 'draft-7' as const,
    legacyHeaders: false,
    handler: (_req: Request, _res: Response, next: NextFunction) => next(AppError.rateLimited()),
  };
  const perIp = rateLimit({ ...options, limit: 20 });
  // Signed-in writes: change-password checks the current password, so it must not be brute-forceable.
  const perIpSignedIn = rateLimit({ ...options, limit: 30 });
  const perEmail = rateLimit({
    ...options,
    limit: 5,
    keyGenerator: (_req, res) => validatedInput<EmailRequestBody>(res, 'body').email,
  });

  router.post('/register', perIp, validate({ body: registerBodySchema }), perEmail, (req, res) => controller.register(req, res));
  router.post('/email-verification', perIp, validate({ body: emailRequestBodySchema }), perEmail, (req, res) => controller.resendEmailVerification(req, res));
  router.post('/email-verification/confirm', perIp, validate({ body: tokenBodySchema }), (req, res) => controller.confirmEmailVerification(req, res));
  router.post('/password-reset', perIp, validate({ body: emailRequestBodySchema }), perEmail, (req, res) => controller.requestPasswordReset(req, res));
  router.post('/password-reset/confirm', perIp, validate({ body: confirmPasswordResetBodySchema }), (req, res) => controller.confirmPasswordReset(req, res));
  router.patch('/', perIpSignedIn, authenticate, validate({ body: updateProfileBodySchema }), (req, res) => controller.updateProfile(req, res));
  router.put('/password', perIpSignedIn, authenticate, validate({ body: changePasswordBodySchema }), (req, res) => controller.changePassword(req, res));
  // GDPR (task 013): export 5 per hour per user (account.yaml); deletion checks the password, so it shares the signed-in limit.
  const perUserExport = rateLimit({ ...options, limit: 5, keyGenerator: (_req, res) => authenticatedUser(res).userId });
  router.get('/export', perIpSignedIn, authenticate, perUserExport, validate({ query: emptyQuerySchema }), (req, res) => controller.exportData(req, res));
  router.post('/deletion', perIpSignedIn, authenticate, validate({ body: accountDeletionBodySchema }), (req, res) => controller.requestDeletion(req, res));
  return router;
}
