/**
 * LAYER    interface/middlewares
 * ROLE     Route guard: reads the httpOnly accessToken cookie, verifies the JWT and stores the claims in
 *          res.locals.auth. Missing, expired or forged token = 401 UNAUTHENTICATED (the frontend then calls
 *          POST /v1/auth/refresh once and retries).
 * PATTERN  Middleware factory, used per route in <feature>Routes.ts: [authenticate] -> [role] -> validate -> controller.
 * RULES    No database access (free tier: a protected request costs no query just to authenticate - task 002).
 *          Controllers read the identity only through authenticatedUser(res).
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { hasValidCsrf } from './csrfMiddleware';
import { AppError } from '../../domain/errors/AppError';
import type { IAccessTokenClaims, IAccessTokenService } from '../../domain/interfaces/IAccessTokenService';

export function authenticate(deps: { accessTokens: IAccessTokenService }): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const token = cookies?.['accessToken'];
    const claims = typeof token === 'string' && token.length > 0 ? deps.accessTokens.verify(token) : null;
    if (!claims) {
      next(AppError.unauthenticated());
      return;
    }
    res.locals['auth'] = claims;
    next();
  };
}

/**
 * Optional identity for routes open to everyone (CSRF-exempt). Without a matching CSRF header/cookie pair the
 * request continues anonymously (a cross-site page cannot borrow the session). With it, the access token must be
 * valid (else 401, so the client refreshes) and its claims are stored.
 * Read with optionalUser(res).
 */
export function identifyIfPresent(deps: { accessTokens: IAccessTokenService }): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!hasValidCsrf(req)) {
      next();
      return;
    }
    // A matching CSRF pair means the browser holds a session: an expired access token is a 401, so the client
    // refreshes and retries instead of silently getting anonymous answers.
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const token = cookies?.['accessToken'];
    const claims = typeof token === 'string' && token.length > 0 ? deps.accessTokens.verify(token) : null;
    if (!claims) {
      next(AppError.unauthenticated());
      return;
    }
    res.locals['auth'] = claims;
    next();
  };
}

/** The identity identifyIfPresent() stored, or null for anonymous callers. */
export function optionalUser(res: Response): IAccessTokenClaims | null {
  return (res.locals['auth'] as IAccessTokenClaims | undefined) ?? null;
}

/** The identity authenticate() stored. Only call it on routes guarded by authenticate(). */
export function authenticatedUser(res: Response): IAccessTokenClaims {
  const claims = res.locals['auth'] as IAccessTokenClaims | undefined;
  if (!claims) throw AppError.unauthenticated();
  return claims;
}
