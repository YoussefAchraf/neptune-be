/**
 * LAYER    infrastructure/services (ADAPTER)
 * ROLE     Implements IAccountMailer over SMTP with nodemailer (provider-neutral, Q-003: Brevo in production,
 *          Mailpit locally). Builds the frontend links from APP_BASE_URL with the token in the URL FRAGMENT
 *          (/verify-email#token=..., /reset-password#token=...), so tokens never reach server or proxy logs.
 * RULES    The only file that imports nodemailer. Never logs the recipient, the token or the link.
 */
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { accountDeletionEmail, alreadyRegisteredEmail, healthReminderEmail, organizationInviteEmail, passwordResetEmail, verificationEmail } from './accountEmailTemplates';
import type { IRenderedEmail } from './accountEmailTemplates';
import type { IAccountMailer, MailLocale } from '../../domain/interfaces/IAccountMailer';

export interface ISmtpSettings {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  password?: string;
}

export class SmtpAccountMailer implements IAccountMailer {
  private readonly transporter: Transporter;

  constructor(
    smtp: ISmtpSettings,
    private readonly from: string,
    private readonly appBaseUrl: string,
  ) {
    this.transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      ...(smtp.user ? { auth: { user: smtp.user, pass: smtp.password ?? '' } } : {}),
    });
  }

  async sendVerification(message: { to: string; locale: MailLocale; displayName: string; token: string }): Promise<void> {
    await this.send(message.to, verificationEmail(message.locale, message.displayName, `${this.appBaseUrl}/verify-email#token=${message.token}`));
  }

  async sendAlreadyRegistered(message: { to: string; locale: MailLocale }): Promise<void> {
    await this.send(message.to, alreadyRegisteredEmail(message.locale, `${this.appBaseUrl}/sign-in`));
  }

  async sendPasswordReset(message: { to: string; locale: MailLocale; token: string }): Promise<void> {
    await this.send(message.to, passwordResetEmail(message.locale, `${this.appBaseUrl}/reset-password#token=${message.token}`));
  }

  async sendHealthReminder(message: { to: string; locale: MailLocale; displayName: string }): Promise<void> {
    await this.send(message.to, healthReminderEmail(message.locale, message.displayName, `${this.appBaseUrl}/check-in`));
  }

  async sendOrganizationInvite(message: { to: string; locale: MailLocale; organizationName: string; token: string }): Promise<void> {
    const link = `${this.appBaseUrl}/org-invite#token=${encodeURIComponent(message.token)}`;
    await this.send(message.to, organizationInviteEmail(message.locale, message.organizationName, link));
  }

  async sendAccountDeletionScheduled(message: { to: string; locale: MailLocale; displayName: string; purgeOn: string }): Promise<void> {
    await this.send(message.to, accountDeletionEmail(message.locale, message.displayName, message.purgeOn, `${this.appBaseUrl}/`));
  }

  private async send(to: string, email: IRenderedEmail): Promise<void> {
    await this.transporter.sendMail({ from: this.from, to, subject: email.subject, text: email.text, html: email.html });
  }
}
