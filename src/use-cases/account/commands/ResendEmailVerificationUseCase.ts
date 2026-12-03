/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND)
 * ROLE     POST /v1/account/email-verification: a new verification link for an existing, active, unverified
 *          account (the new link invalidates older ones). Any other address: nothing happens.
 * RULES    Always returns the same (nothing) - the controller answers 202 either way. The email is not awaited.
 */
import type { IssueEmailTokenUseCase } from './IssueEmailTokenUseCase';
import type { IAccountMailer, MailLocale } from '../../../domain/interfaces/IAccountMailer';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';

export class ResendEmailVerificationUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly issueEmailToken: IssueEmailTokenUseCase,
    private readonly mailer: IAccountMailer,
    private readonly logger: ILogger,
  ) {}

  async execute(command: { email: string; locale: MailLocale }): Promise<void> {
    const user = await this.users.findByEmail(command.email.trim().toLowerCase());
    if (!user || user.isEmailVerified || user.status === 'disabled') return;
    const token = await this.issueEmailToken.execute({ userId: user.id, purpose: 'verify_email' });
    this.mailer
      .sendVerification({ to: user.email, locale: command.locale, displayName: user.displayName, token })
      .catch((error: unknown) => this.logger.error('email.send_failed', { kind: 'verification', userId: user.id, error: String(error) }));
  }
}
