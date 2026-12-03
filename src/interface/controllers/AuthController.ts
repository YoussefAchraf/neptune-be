/**
 * LAYER    interface/controllers
 * ROLE     HTTP adapter of the auth feature (contracts/openapi/auth.yaml 2.0.0). Session cookies are written and
 *          cleared through interface/sessionCookies.ts (flags documented there).
 * PATTERN  Controller with injected use cases + cookie settings. Methods named by intent.
 * RULES    No business logic; expected failures are AppErrors for the global handler. Tokens are never
 *          logged or put in a response body.
 */
import type { Request, Response } from 'express';
import type { LoginUseCase } from '../../use-cases/auth/commands/LoginUseCase';
import type { LogoutUseCase } from '../../use-cases/auth/commands/LogoutUseCase';
import type { RefreshSessionUseCase } from '../../use-cases/auth/commands/RefreshSessionUseCase';
import type { GetCurrentUserUseCase } from '../../use-cases/auth/queries/GetCurrentUserUseCase';
import { authenticatedUser } from '../middlewares/authenticateMiddleware';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import { presentCurrentUser } from '../presenters/CurrentUserPresenter';

import { AUTH_COOKIES, clearSessionCookies, setSessionCookies } from '../sessionCookies';
import type { IAuthCookieSettings } from '../sessionCookies';
import type { LoginBody } from '../validation/authSchemas';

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
    setSessionCookies(res, tokens, this.cookies);
    res.status(200).json(presentCurrentUser(user));
  }

  async refresh(req: Request, res: Response): Promise<void> {
    const tokens = await this.refreshSession.execute({ refreshToken: readCookie(req, AUTH_COOKIES.refresh) });
    setSessionCookies(res, tokens, this.cookies);
    res.status(204).end();
  }

  async logout(req: Request, res: Response): Promise<void> {
    await this.logoutUser.execute({ refreshToken: readCookie(req, AUTH_COOKIES.refresh) });
    clearSessionCookies(res, this.cookies);
    res.status(204).end();
  }

  async whoami(_req: Request, res: Response): Promise<void> {
    const { userId } = authenticatedUser(res);
    const view = await this.getCurrentUser.execute({ userId });
    res.status(200).json(presentCurrentUser(view));
  }
}

function readCookie(req: Request, name: string): string | undefined {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[name];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

