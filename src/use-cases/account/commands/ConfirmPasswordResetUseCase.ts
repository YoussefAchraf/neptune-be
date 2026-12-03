/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND)
 * ROLE     POST /v1/account/password-reset/confirm: sets the new password, consumes the token, marks the email
 *          verified (the user proved they own it) and revokes EVERY refresh token of the user. No sign-in.
 * RULES    Unknown, used, expired or wrong-purpose token -> 400 TOKEN_INVALID. New password equal to the email ->
 *          422 validation.passwordWeak (the token stays usable so the user can retry).
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IEmailTokenRepository } from '../../../domain/interfaces/IEmailTokenRepository';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IPasswordHasher } from '../../../domain/interfaces/IPasswordHasher';
import type { IRefreshTokenRepository } from '../../../domain/interfaces/IRefreshTokenRepository';
import type { ISecureTokenGenerator } from '../../../domain/interfaces/ISecureTokenGenerator';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';

export class ConfirmPasswordResetUseCase {
  constructor(
    private readonly emailTokens: IEmailTokenRepository,
    private readonly users: IUserRepository,
    private readonly refreshTokens: IRefreshTokenRepository,
    private readonly secureTokens: ISecureTokenGenerator,
    private readonly hasher: IPasswordHasher,
    private readonly clock: IClock,
    private readonly logger: ILogger,
  ) {}

  async execute(command: { token: string; newPassword: string }): Promise<void> {
    const now = this.clock.now();
    const stored = await this.emailTokens.findByHash(this.secureTokens.hash(command.token));
    if (!stored?.isUsable('reset_password', now)) throw AppError.tokenInvalid();
    const user = await this.users.findById(stored.userId);
    if (!user) throw AppError.tokenInvalid();
    if (command.newPassword.toLowerCase() === user.email) throw AppError.validation({ newPassword: 'validation.passwordWeak' });

    user.changePassword(await this.hasher.hash(command.newPassword), now);
    user.markEmailVerified(now);
    await this.users.save(user);
    stored.consume(now);
    await this.emailTokens.save(stored);
    await this.refreshTokens.revokeAllForUser(user.id, now);
    this.logger.info('account.password_reset', { userId: user.id });
  }
}
