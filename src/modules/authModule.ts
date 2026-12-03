/**
 * LAYER    modules (composition root)
 * ROLE     Wires the auth feature (contracts/openapi/auth.yaml 2.0.0): ports -> use cases (IssueSession is
 *          shared by login and refresh) -> AuthController (+ cookie settings) -> authRoutes at /v1/auth.
 * PATTERN  create<Feature>Module: FeatureModuleFactory, registered in modules/index.ts.
 */
import type { FeatureModuleFactory } from './types';
import { AuthController } from '../interface/controllers/AuthController';
import { authenticate } from '../interface/middlewares/authenticateMiddleware';
import { loginRateLimit } from '../interface/middlewares/rateLimitMiddleware';
import { authRoutes } from '../interface/routes/authRoutes';
import { IssueSessionUseCase } from '../use-cases/auth/commands/IssueSessionUseCase';
import { LoginUseCase } from '../use-cases/auth/commands/LoginUseCase';
import { LogoutUseCase } from '../use-cases/auth/commands/LogoutUseCase';
import { RefreshSessionUseCase } from '../use-cases/auth/commands/RefreshSessionUseCase';
import { GetCurrentUserUseCase } from '../use-cases/auth/queries/GetCurrentUserUseCase';

export const createAuthModule: FeatureModuleFactory = (deps) => {
  const { refreshTokens, users, userReads } = deps.repositories;
  const issueSession = new IssueSessionUseCase(
    refreshTokens,
    deps.accessTokens,
    deps.secureTokens,
    deps.clock,
    deps.ids,
    deps.authSettings.refreshTokenTtlMs,
  );
  const controller = new AuthController(
    new LoginUseCase(users, deps.hasher, issueSession, deps.logger),
    new RefreshSessionUseCase(refreshTokens, users, deps.secureTokens, issueSession, deps.clock, deps.logger),
    new LogoutUseCase(refreshTokens, deps.secureTokens, deps.clock, deps.logger),
    new GetCurrentUserUseCase(userReads),
    {
      secure: deps.authSettings.cookieSecure,
      refreshCookiePath: deps.authSettings.refreshCookiePath,
      sessionMaxAgeMs: deps.authSettings.refreshTokenTtlMs,
    },
  );
  return {
    name: 'auth',
    basePath: '/auth',
    router: authRoutes({
      controller,
      authenticate: authenticate({ accessTokens: deps.accessTokens }),
      loginRateLimit: loginRateLimit(),
    }),
  };
};
