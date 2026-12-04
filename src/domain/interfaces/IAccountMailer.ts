/**
 * LAYER    domain/interfaces (PORT)
 * ROLE     The account emails, by MEANING (not "send an email"): the use cases say what happened, the adapter
 *          owns wording, language and transport (infrastructure/services/SmtpAccountMailer.ts; LogOnlyAccountMailer
 *          when SMTP is not configured; an in-memory fake in tests).
 * RULES    Links are built by the adapter from the frontend origin (APP_BASE_URL) and carry the raw token in the
 *          URL fragment. Implementations never log the address, the token or the link.
 */
export type MailLocale = 'fr' | 'en';

export interface IAccountMailer {
  /** New account (or resend): link to /verify-email. */
  sendVerification(message: { to: string; locale: MailLocale; displayName: string; token: string }): Promise<void>;
  /** Someone tried to register with an address that already has an account: suggest sign-in / reset. */
  sendAlreadyRegistered(message: { to: string; locale: MailLocale }): Promise<void>;
  /** Password reset requested: link to /reset-password. */
  sendPasswordReset(message: { to: string; locale: MailLocale; token: string }): Promise<void>;
  /** Daily job (task 009): a consented user's session ended 24-48 h ago without a health check-in: link to /check-in. */
  sendHealthReminder(message: { to: string; locale: MailLocale; displayName: string }): Promise<void>;
  /** Task 010: an organization admin invited this address: link to /org-invite#token=. */
  sendOrganizationInvite(message: { to: string; locale: MailLocale; organizationName: string; token: string }): Promise<void>;
  /** Task 013: the account deletion is scheduled; `purgeOn` = ISO calendar day of the final erasure. */
  sendAccountDeletionScheduled(message: { to: string; locale: MailLocale; displayName: string; purgeOn: string }): Promise<void>;
}
