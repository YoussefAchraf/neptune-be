/**
 * LAYER    modules (composition root)
 * ROLE     Wires account use cases and their HTTP adapter.
 */
import type { FeatureModuleFactory } from './types';
import { AccountController } from '../interface/controllers/AccountController';
import { authenticate } from '../interface/middlewares/authenticateMiddleware';
import { accountRoutes } from '../interface/routes/accountRoutes';
import { ChangePasswordUseCase } from '../use-cases/account/commands/ChangePasswordUseCase';
import { ConfirmEmailVerificationUseCase } from '../use-cases/account/commands/ConfirmEmailVerificationUseCase';
import { ConfirmPasswordResetUseCase } from '../use-cases/account/commands/ConfirmPasswordResetUseCase';
import { IssueEmailTokenUseCase } from '../use-cases/account/commands/IssueEmailTokenUseCase';
import { RegisterUseCase } from '../use-cases/account/commands/RegisterUseCase';
import { RequestAccountDeletionUseCase } from '../use-cases/account/commands/RequestAccountDeletionUseCase';
import { RequestPasswordResetUseCase } from '../use-cases/account/commands/RequestPasswordResetUseCase';
import { ResendEmailVerificationUseCase } from '../use-cases/account/commands/ResendEmailVerificationUseCase';
import { UpdateProfileUseCase } from '../use-cases/account/commands/UpdateProfileUseCase';
import { ExportAccountDataUseCase } from '../use-cases/account/queries/ExportAccountDataUseCase';
import { IssueSessionUseCase } from '../use-cases/auth/commands/IssueSessionUseCase';

export const createAccountModule: FeatureModuleFactory = (deps) => {
  const { accountMailer, authSettings, accessTokens, clock, hasher, ids, logger, secureTokens } = deps;
  const { emailTokens, refreshTokens, users } = deps.repositories;
  const issueEmailToken = new IssueEmailTokenUseCase(emailTokens, secureTokens, clock, ids);
  const issueSession = new IssueSessionUseCase(refreshTokens, accessTokens, secureTokens, clock, ids, authSettings.refreshTokenTtlMs);
  const controller = new AccountController({
    register: new RegisterUseCase(users, hasher, issueEmailToken, accountMailer, clock, ids, logger),
    resendEmailVerification: new ResendEmailVerificationUseCase(users, issueEmailToken, accountMailer, logger),
    confirmEmailVerification: new ConfirmEmailVerificationUseCase(emailTokens, users, secureTokens, issueSession, clock, logger),
    requestPasswordReset: new RequestPasswordResetUseCase(users, issueEmailToken, accountMailer, logger),
    confirmPasswordReset: new ConfirmPasswordResetUseCase(emailTokens, users, refreshTokens, secureTokens, hasher, clock, logger),
    updateProfile: new UpdateProfileUseCase(users, clock, deps.repositories.organizations),
    changePassword: new ChangePasswordUseCase(users, refreshTokens, hasher, issueSession, clock, logger),
    exportData: new ExportAccountDataUseCase(users, deps.repositories.accountData, deps.repositories.organizations, clock),
    requestDeletion: new RequestAccountDeletionUseCase(users, refreshTokens, deps.repositories.organizations, hasher, accountMailer, clock, logger),
  }, {
    secure: authSettings.cookieSecure,
    refreshCookiePath: authSettings.refreshCookiePath,
    sessionMaxAgeMs: authSettings.refreshTokenTtlMs,
  });
  return { name: 'account', basePath: '/account', router: accountRoutes({ controller, authenticate: authenticate({ accessTokens }) }) };
};
