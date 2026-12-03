/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND)
 * ROLE     POST /v1/account/email-verification/confirm: consumes the link token, marks the email verified and
 *          opens a session (same tokens as login, through IssueSessionUseCase).
 * RULES    Unknown, used, expired or wrong-purpose token -> 400 TOKEN_INVALID. A disabled account -> 403
 *          FORBIDDEN and no session (the token is still consumed: links are single use).
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IEmailTokenRepository } from '../../../domain/interfaces/IEmailTokenRepository';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { ISecureTokenGenerator } from '../../../domain/interfaces/ISecureTokenGenerator';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';
import type { ISessionTokens, IssueSessionUseCase } from '../../auth/commands/IssueSessionUseCase';
import { toCurrentUserView } from '../../auth/queries/GetCurrentUserUseCase';
import type { ICurrentUserView } from '../../auth/queries/GetCurrentUserUseCase';

export class ConfirmEmailVerificationUseCase {
  constructor(
    private readonly emailTokens: IEmailTokenRepository,
    private readonly users: IUserRepository,
    private readonly secureTokens: ISecureTokenGenerator,
    private readonly issueSession: IssueSessionUseCase,
    private readonly clock: IClock,
    private readonly logger: ILogger,
  ) {}

  async execute(command: { token: string }): Promise<{ user: ICurrentUserView; tokens: ISessionTokens }> {
    const now = this.clock.now();
    const stored = await this.emailTokens.findByHash(this.secureTokens.hash(command.token));
    if (!stored?.isUsable('verify_email', now)) throw AppError.tokenInvalid();
    const user = await this.users.findById(stored.userId);
    if (!user) throw AppError.tokenInvalid();

    stored.consume(now);
    await this.emailTokens.save(stored);
    if (user.status === 'disabled') throw AppError.forbidden('Account disabled');

    user.markEmailVerified(now);
    await this.users.save(user);
    const tokens = await this.issueSession.execute({ userId: user.id, platformRole: user.platformRole });
    this.logger.info('account.email_verified', { userId: user.id });
    return { user: toCurrentUserView(user), tokens };
  }
}
