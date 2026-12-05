/**
 * TEST HELPER  IAccountMailer that records what would have been sent, so tests can read the raw token out of
 * the "email" exactly like a user would read it from the link.
 */
import type { IAccountMailer, MailLocale } from '../../src/domain/interfaces/IAccountMailer';

export interface ISentMail {
  kind: 'verification' | 'alreadyRegistered' | 'passwordReset' | 'healthReminder' | 'organizationInvite' | 'accountDeletionScheduled';
  to: string;
  locale: MailLocale;
  token?: string;
}

export class FakeAccountMailer implements IAccountMailer {
  readonly sent: ISentMail[] = [];

  async sendVerification(message: { to: string; locale: MailLocale; displayName: string; token: string }): Promise<void> {
    this.sent.push({ kind: 'verification', to: message.to, locale: message.locale, token: message.token });
  }

  async sendAlreadyRegistered(message: { to: string; locale: MailLocale }): Promise<void> {
    this.sent.push({ kind: 'alreadyRegistered', to: message.to, locale: message.locale });
  }

  async sendPasswordReset(message: { to: string; locale: MailLocale; token: string }): Promise<void> {
    this.sent.push({ kind: 'passwordReset', to: message.to, locale: message.locale, token: message.token });
  }

  async sendHealthReminder(message: { to: string; locale: MailLocale; displayName: string }): Promise<void> {
    this.sent.push({ kind: 'healthReminder', to: message.to, locale: message.locale });
  }

  async sendOrganizationInvite(message: { to: string; locale: MailLocale; organizationName: string; token: string }): Promise<void> {
    this.sent.push({ kind: 'organizationInvite', to: message.to, locale: message.locale, token: message.token });
  }

  async sendAccountDeletionScheduled(message: { to: string; locale: MailLocale; displayName: string; purgeOn: string }): Promise<void> {
    this.sent.push({ kind: 'accountDeletionScheduled', to: message.to, locale: message.locale, token: message.purgeOn });
  }

  last(): ISentMail | undefined {
    return this.sent.at(-1);
  }
}
