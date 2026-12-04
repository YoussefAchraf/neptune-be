/**
 * LAYER    infrastructure/services (adapter detail)
 * ROLE     Renders the account emails (subject, plain text, minimal HTML) from the wording in emails/<locale>.json.
 *          Used by the mail adapters only - the domain speaks in meanings (IAccountMailer), not in words.
 * RULES    Wording lives in the JSON files (code stays ASCII). Every interpolated value is HTML-escaped. Links are
 *          built by the caller and carry the token in the URL fragment. No tracking pixels, no remote images.
 */
import en from './emails/en.json';
import fr from './emails/fr.json';
import type { MailLocale } from '../../domain/interfaces/IAccountMailer';

export interface IRenderedEmail {
  subject: string;
  text: string;
  html: string;
}

interface IEmailCopy {
  subject: string;
  greeting?: string;
  lines: string[];
  label: string;
  ignore: string;
}

type CopyKind = 'verify' | 'existing' | 'reset' | 'healthReminder' | 'organizationInvite' | 'accountDeletion';

const COPY: Record<MailLocale, Record<CopyKind, IEmailCopy>> = { fr, en };

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function render(copy: IEmailCopy, link: string, name?: string): IRenderedEmail {
  const paragraphs = [...(copy.greeting && name !== undefined ? [copy.greeting.replace('{{name}}', name)] : []), ...copy.lines];
  const text = [...paragraphs, link, '', copy.ignore].join('\n');
  const body = [
    ...paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`),
    `<p><a href="${escapeHtml(link)}">${escapeHtml(copy.label)}</a></p>`,
    `<p>${escapeHtml(copy.ignore)}</p>`,
  ].join('');
  const html = `<!doctype html><html><body style="font-family:sans-serif;line-height:1.5">${body}</body></html>`;
  return { subject: copy.subject, text, html };
}

export function verificationEmail(locale: MailLocale, displayName: string, link: string): IRenderedEmail {
  return render(COPY[locale].verify, link, displayName);
}

export function alreadyRegisteredEmail(locale: MailLocale, signInLink: string): IRenderedEmail {
  return render(COPY[locale].existing, signInLink);
}

export function passwordResetEmail(locale: MailLocale, link: string): IRenderedEmail {
  return render(COPY[locale].reset, link);
}

export function healthReminderEmail(locale: MailLocale, displayName: string, link: string): IRenderedEmail {
  return render(COPY[locale].healthReminder, link, displayName);
}

/** Task 010: `{{organization}}` in the copy is replaced by the (escaped at render) organization name. */
export function organizationInviteEmail(locale: MailLocale, organizationName: string, link: string): IRenderedEmail {
  const copy = COPY[locale].organizationInvite;
  const fill = (value: string): string => value.replaceAll('{{organization}}', organizationName);
  return render({ ...copy, subject: fill(copy.subject), lines: copy.lines.map(fill), label: fill(copy.label) }, link);
}

/** Task 013: `{{date}}` in the copy is replaced by the purge day (YYYY-MM-DD). */
export function accountDeletionEmail(locale: MailLocale, displayName: string, purgeOn: string, link: string): IRenderedEmail {
  const copy = COPY[locale].accountDeletion;
  const fill = (value: string): string => value.replaceAll('{{date}}', purgeOn);
  return render({ ...copy, lines: copy.lines.map(fill) }, link, displayName);
}
