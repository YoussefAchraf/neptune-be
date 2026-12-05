/**
 * LAYER    interface/middlewares
 * ROLE     Double-submit CSRF check (ADR 0002, conventions.md section 5): every POST/PUT/PATCH/DELETE must
 *          echo the readable csrfToken cookie in the X-CSRF-Token header. A cross-site page can make the
 *          browser send the cookie but cannot read it, so it cannot produce the header.
 * PATTERN  Middleware factory, mounted ONCE in app.ts before the /v1 feature mounts.
 * RULES    Exempt only the routes listed in conventions.md section 5 (no session exists yet, or another proof
 *          replaces the cookie). Constant-time comparison. Failure = 403 CSRF_INVALID.
 */
import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../../domain/errors/AppError';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** conventions.md section 5. */
export const CSRF_EXEMPT_PATHS: ReadonlySet<string> = new Set([
  '/v1/auth/login',
  '/v1/account/register',
  '/v1/account/email-verification',
  '/v1/account/email-verification/confirm',
  '/v1/account/password-reset',
  '/v1/account/password-reset/confirm',
  // Anonymous callers may chat. A signed-in caller's identity is only used when the CSRF header matches
  // (interface/middlewares/authenticateMiddleware.ts identifyIfPresent), so a cross-site request stays anonymous.
  '/v1/assistant/chat',
  // Internal daily jobs (task 009): no cookie involved, the Bearer JOBS_TOKEN is the proof.
  '/v1/internal/jobs/daily',
  // Stripe webhook (task 012): no cookie involved, the Stripe-Signature HMAC is the proof.
  '/v1/webhooks/stripe',
]);

/**
 * Path prefixes without CSRF (conventions.md section 5): the terminal version (task 028) is anonymous - it never reads
 * the session cookies - so a forged request can do nothing a plain curl could not; its rate limit is the guard.
 */
export const CSRF_EXEMPT_PREFIXES: readonly string[] = ['/v1/terminal/'];

/** Paths outside /v1 are the terminal version at the site root (task 030): no cookie is read there either. */
function isOutsideApi(path: string): boolean {
  return !path.startsWith('/v1/');
}

export function sameToken(cookie: unknown, header: unknown): boolean {
  if (typeof cookie !== 'string' || typeof header !== 'string' || cookie.length === 0) return false;
  const a = Buffer.from(cookie);
  const b = Buffer.from(header);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** True when the request echoes the csrfToken cookie in X-CSRF-Token. */
export function hasValidCsrf(req: Request): boolean {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  return sameToken(cookies?.['csrfToken'], req.get('X-CSRF-Token'));
}

export function csrfMiddleware(): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (SAFE_METHODS.has(req.method) || CSRF_EXEMPT_PATHS.has(req.path.replace(/\/+$/, '')) || CSRF_EXEMPT_PREFIXES.some((prefix) => req.path.startsWith(prefix)) || isOutsideApi(req.path)) {
      next();
      return;
    }
    const cookies = req.cookies as Record<string, unknown> | undefined;
    if (!sameToken(cookies?.['csrfToken'], req.get('X-CSRF-Token'))) {
      next(AppError.csrfInvalid());
      return;
    }
    next();
  };
}
