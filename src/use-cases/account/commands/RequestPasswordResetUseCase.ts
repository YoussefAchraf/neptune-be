/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND)
 * ROLE     POST /v1/account/password-reset: an existing, active account gets a reset link (1 h; a new link
 *          invalidates older ones). Any other address: nothing happens.
 * RULES    Always returns the same (nothing) - the controller answers 202 either way. The email is not awaited.
 */
import type { IssueEmailTokenUseCase } from './IssueEmailTokenUseCase';
import type { IAccountMailer, MailLocale } from '../../../domain/interfaces/IAccountMailer';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';

export class RequestPasswordResetUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly issueEmailToken: IssueEmailTokenUseCase,
    private readonly mailer: IAccountMailer,
    private readonly logger: ILogger,
  ) {}

  async execute(command: { email: string; locale: MailLocale }): Promise<void> {
    const user = await this.users.findByEmail(command.email.trim().toLowerCase());
    if (!user || user.status === 'disabled') return;
    const token = await this.issueEmailToken.execute({ userId: user.id, purpose: 'reset_password' });
    this.logger.info('account.password_reset_requested', { userId: user.id });
    this.mailer
      .sendPasswordReset({ to: user.email, locale: command.locale, token })
      .catch((error: unknown) => this.logger.error('email.send_failed', { kind: 'passwordReset', userId: user.id, error: String(error) }));
  }
}
