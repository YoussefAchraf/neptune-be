/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND)
 * ROLE     PUT /v1/account/password: checks the current password, sets the new one, revokes EVERY refresh token
 *          of the user (signs out other devices) and issues a fresh session for the caller.
 * RULES    Wrong current password -> 422 { currentPassword: validation.currentPassword } (account.yaml). New
 *          password equal to the email -> 422 validation.passwordWeak. User gone or disabled -> 401.
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IPasswordHasher } from '../../../domain/interfaces/IPasswordHasher';
import type { IRefreshTokenRepository } from '../../../domain/interfaces/IRefreshTokenRepository';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';
import type { ISessionTokens, IssueSessionUseCase } from '../../auth/commands/IssueSessionUseCase';

export class ChangePasswordUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly refreshTokens: IRefreshTokenRepository,
    private readonly hasher: IPasswordHasher,
    private readonly issueSession: IssueSessionUseCase,
    private readonly clock: IClock,
    private readonly logger: ILogger,
  ) {}

  async execute(command: { userId: string; currentPassword: string; newPassword: string }): Promise<ISessionTokens> {
    const user = await this.users.findById(command.userId);
    if (!user || user.status === 'disabled') throw AppError.unauthenticated('Session no longer valid');
    if (!(await this.hasher.verify(command.currentPassword, user.passwordHash))) {
      throw AppError.validation({ currentPassword: 'validation.currentPassword' });
    }
    if (command.newPassword.toLowerCase() === user.email) throw AppError.validation({ newPassword: 'validation.passwordWeak' });

    const now = this.clock.now();
    user.changePassword(await this.hasher.hash(command.newPassword), now);
    await this.users.save(user);
    await this.refreshTokens.revokeAllForUser(user.id, now);
    this.logger.info('account.password_changed', { userId: user.id });
    return this.issueSession.execute({ userId: user.id, platformRole: user.platformRole });
  }
}
