/**
 * LAYER    interface/controllers
 * ROLE     HTTP adapter of the auth feature (contracts/openapi/auth.yaml 2.0.0) and the ONLY owner of the
 *          session cookies (conventions.md section 5):
 *            accessToken   httpOnly, sameSite lax,    path /,                    max-age = JWT TTL
 *            refreshToken  httpOnly, sameSite strict, path REFRESH_COOKIE_PATH, max-age = refresh-token TTL
 *            csrfToken     readable, sameSite lax,    path /,                    max-age = refresh-token TTL
 *          `secure` follows COOKIE_SECURE (true in production).
 * PATTERN  Controller with injected use cases + cookie settings. Methods named by intent.
 * RULES    No business logic; expected failures are AppErrors for the global handler. Tokens are never
 *          logged or put in a response body.
 */
import type { CookieOptions, Request, Response } from 'express';
import type { ISessionTokens } from '../../use-cases/auth/commands/IssueSessionUseCase';
import type { LoginUseCase } from '../../use-cases/auth/commands/LoginUseCase';
import type { LogoutUseCase } from '../../use-cases/auth/commands/LogoutUseCase';
import type { RefreshSessionUseCase } from '../../use-cases/auth/commands/RefreshSessionUseCase';
import type { GetCurrentUserUseCase } from '../../use-cases/auth/queries/GetCurrentUserUseCase';
import { authenticatedUser } from '../middlewares/authenticateMiddleware';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import { presentCurrentUser } from '../presenters/CurrentUserPresenter';
import type { LoginBody } from '../validation/authSchemas';

export interface IAuthCookieSettings {
  secure: boolean;
  refreshCookiePath: string;
  /** Lifetime of the refresh and CSRF cookies: the refresh-token TTL (a rotation restarts it). */
  sessionMaxAgeMs: number;
}

export const AUTH_COOKIES = { access: 'accessToken', refresh: 'refreshToken', csrf: 'csrfToken' } as const;

export class AuthController {
  constructor(
    private readonly loginUser: LoginUseCase,
    private readonly refreshSession: RefreshSessionUseCase,
    private readonly logoutUser: LogoutUseCase,
    private readonly getCurrentUser: GetCurrentUserUseCase,
    private readonly cookies: IAuthCookieSettings,
  ) {}

  async login(_req: Request, res: Response): Promise<void> {
    const body = validatedInput<LoginBody>(res, 'body');
    const { user, tokens } = await this.loginUser.execute(body);
    this.setSessionCookies(res, tokens);
    res.status(200).json(presentCurrentUser(user));
  }

  async refresh(req: Request, res: Response): Promise<void> {
    const tokens = await this.refreshSession.execute({ refreshToken: readCookie(req, AUTH_COOKIES.refresh) });
    this.setSessionCookies(res, tokens);
    res.status(204).end();
  }

  async logout(req: Request, res: Response): Promise<void> {
    await this.logoutUser.execute({ refreshToken: readCookie(req, AUTH_COOKIES.refresh) });
    const { access, refresh, csrf } = this.cookieOptions();
    res.clearCookie(AUTH_COOKIES.access, access);
    res.clearCookie(AUTH_COOKIES.refresh, refresh);
    res.clearCookie(AUTH_COOKIES.csrf, csrf);
    res.status(204).end();
  }

  async whoami(_req: Request, res: Response): Promise<void> {
    const { userId } = authenticatedUser(res);
    const view = await this.getCurrentUser.execute({ userId });
    res.status(200).json(presentCurrentUser(view));
  }

  private setSessionCookies(res: Response, tokens: ISessionTokens): void {
    const { access, refresh, csrf } = this.cookieOptions();
    const sessionMaxAge = this.cookies.sessionMaxAgeMs;
    res.cookie(AUTH_COOKIES.access, tokens.accessToken, { ...access, maxAge: tokens.accessTokenTtlSeconds * 1000 });
    res.cookie(AUTH_COOKIES.refresh, tokens.refreshToken, { ...refresh, maxAge: sessionMaxAge });
    res.cookie(AUTH_COOKIES.csrf, tokens.csrfToken, { ...csrf, maxAge: sessionMaxAge });
  }

  /** Name + path + flags, WITHOUT lifetime: res.clearCookie must match them exactly (Express sets the past expiry). */
  private cookieOptions(): { access: CookieOptions; refresh: CookieOptions; csrf: CookieOptions } {
    const secure = this.cookies.secure;
    return {
      access: { httpOnly: true, secure, sameSite: 'lax', path: '/' },
      refresh: { httpOnly: true, secure, sameSite: 'strict', path: this.cookies.refreshCookiePath },
      csrf: { httpOnly: false, secure, sameSite: 'lax', path: '/' },
    };
  }
}

function readCookie(req: Request, name: string): string | undefined {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[name];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

