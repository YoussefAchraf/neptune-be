/**
 * LAYER    interface/middlewares
 * ROLE     Request rate limits per client IP (express-rate-limit, in-memory store). Over the limit =
 *          429 RATE_LIMITED with a Retry-After header, through the global error handler.
 * PATTERN  Middleware factories. globalRateLimit() is mounted once in app.ts before /v1; authRoutes.ts applies
 *          authRateLimit() to the whole /v1/auth router and loginRateLimit() to POST /login. Each call builds its
 *          own store (tests stay isolated).
 * RULES    In-memory on purpose: one free Render instance, no Redis (ADR 0008). Counters reset on restart
 *          or sleep, which is acceptable at tier S. The client IP comes from req.ip, so TRUST_PROXY must
 *          match the real proxy hops (config/env.ts). Login counts FAILED attempts only, so a user who
 *          signs in successfully is never locked out by their own sessions.
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../domain/errors/AppError';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

export interface IRateLimitSettings {
  windowMs: number;
  limit: number;
}

export const GLOBAL_RATE_LIMIT: IRateLimitSettings = { windowMs: FIFTEEN_MINUTES_MS, limit: 300 };
export const LOGIN_RATE_LIMIT: IRateLimitSettings = { windowMs: FIFTEEN_MINUTES_MS, limit: 10 };
/** Session endpoints (whoami, refresh, logout): far above one user's needs, low enough to stop token probing. */
export const AUTH_RATE_LIMIT: IRateLimitSettings = { windowMs: FIFTEEN_MINUTES_MS, limit: 100 };

function limiter(settings: IRateLimitSettings, skipSuccessfulRequests: boolean): RequestHandler {
  return rateLimit({
    windowMs: settings.windowMs,
    limit: settings.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests,
    handler: (_req: Request, _res: Response, next: NextFunction) => next(AppError.rateLimited()),
  });
}

export function globalRateLimit(settings: IRateLimitSettings = GLOBAL_RATE_LIMIT): RequestHandler {
  return limiter(settings, false);
}

export function authRateLimit(settings: IRateLimitSettings = AUTH_RATE_LIMIT): RequestHandler {
  return limiter(settings, false);
}

export function loginRateLimit(settings: IRateLimitSettings = LOGIN_RATE_LIMIT): RequestHandler {
  return limiter(settings, true);
}
