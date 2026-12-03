/**
 * LAYER    interface
 * ROLE     The ONLY owner of the session cookies (conventions.md section 5), shared by every controller that
 *          opens or closes a session (auth: login / refresh / logout; account: email confirmation, password change):
 *            accessToken   httpOnly, sameSite lax,    path /,                    max-age = JWT TTL
 *            refreshToken  httpOnly, sameSite strict, path REFRESH_COOKIE_PATH, max-age = refresh-token TTL
 *            csrfToken     readable, sameSite lax,    path /,                    max-age = refresh-token TTL
 *          `secure` follows COOKIE_SECURE (true in production).
 * RULES    Tokens are never logged or put in a response body. clearCookie must reuse the exact name + path + flags.
 */
import type { CookieOptions, Response } from 'express';
import type { ISessionTokens } from '../use-cases/auth/commands/IssueSessionUseCase';

export interface IAuthCookieSettings {
  secure: boolean;
  refreshCookiePath: string;
  /** Lifetime of the refresh and CSRF cookies: the refresh-token TTL (a rotation restarts it). */
  sessionMaxAgeMs: number;
}

export const AUTH_COOKIES = { access: 'accessToken', refresh: 'refreshToken', csrf: 'csrfToken' } as const;

export function setSessionCookies(res: Response, tokens: ISessionTokens, settings: IAuthCookieSettings): void {
  const { access, refresh, csrf } = cookieOptions(settings);
  const sessionMaxAge = settings.sessionMaxAgeMs;
  res.cookie(AUTH_COOKIES.access, tokens.accessToken, { ...access, maxAge: tokens.accessTokenTtlSeconds * 1000 });
  res.cookie(AUTH_COOKIES.refresh, tokens.refreshToken, { ...refresh, maxAge: sessionMaxAge });
  res.cookie(AUTH_COOKIES.csrf, tokens.csrfToken, { ...csrf, maxAge: sessionMaxAge });
}

/** Name + path + flags, WITHOUT lifetime: res.clearCookie must match them exactly (Express sets the past expiry). */
function cookieOptions(settings: IAuthCookieSettings): { access: CookieOptions; refresh: CookieOptions; csrf: CookieOptions } {
  const secure = settings.secure;
  return {
    access: { httpOnly: true, secure, sameSite: 'lax', path: '/' },
    refresh: { httpOnly: true, secure, sameSite: 'strict', path: settings.refreshCookiePath },
    csrf: { httpOnly: false, secure, sameSite: 'lax', path: '/' },
  };
}

export function clearSessionCookies(res: Response, settings: IAuthCookieSettings): void {
  const { access, refresh, csrf } = cookieOptions(settings);
  res.clearCookie(AUTH_COOKIES.access, access);
  res.clearCookie(AUTH_COOKIES.refresh, refresh);
  res.clearCookie(AUTH_COOKIES.csrf, csrf);
}
