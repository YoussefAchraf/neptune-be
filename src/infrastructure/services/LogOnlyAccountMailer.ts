/**
 * LAYER    infrastructure/services (ADAPTER)
 * ROLE     IAccountMailer used when SMTP_HOST is not configured: sends nothing and logs a warning per email kind,
 *          so a deployment without SMTP credentials still boots and an operator sees why no email arrived.
 * RULES    Never logs the recipient, the token or the link (they would turn logs into a takeover tool).
 */
import type { IAccountMailer } from '../../domain/interfaces/IAccountMailer';
import type { ILogger } from '../../domain/interfaces/ILogger';

export class LogOnlyAccountMailer implements IAccountMailer {
  constructor(private readonly logger: ILogger) {}

  async sendVerification(): Promise<void> {
    this.logger.warn('email.not_sent', { kind: 'verification', reason: 'SMTP_HOST not configured' });
  }

  async sendAlreadyRegistered(): Promise<void> {
    this.logger.warn('email.not_sent', { kind: 'alreadyRegistered', reason: 'SMTP_HOST not configured' });
  }

  async sendPasswordReset(): Promise<void> {
    this.logger.warn('email.not_sent', { kind: 'passwordReset', reason: 'SMTP_HOST not configured' });
  }

  async sendHealthReminder(): Promise<void> {
    this.logger.warn('email.not_sent', { kind: 'healthReminder', reason: 'SMTP_HOST not configured' });
  }

  async sendAccountDeletionScheduled(): Promise<void> {
    this.logger.warn('email.not_sent', { kind: 'accountDeletionScheduled', reason: 'SMTP_HOST not configured' });
  }

  async sendOrganizationInvite(): Promise<void> {
    this.logger.warn('email.not_sent', { kind: 'organizationInvite', reason: 'SMTP_HOST not configured' });
  }
}
