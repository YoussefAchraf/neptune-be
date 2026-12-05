/**
 * LAYER    domain/constants
 * ROLE     Health check-in vocabulary (task 009, contracts/domain-model.md "HealthFollowUp", ADR 0007, Q-008).
 * RULES    Plain data only. The consent version is the text version the frontend shows
 *          (i18n key healthConsent.text.<version>); bump it whenever the consent wording changes.
 */
export const HEALTH_SYMPTOMS = ['otitis', 'gastroenteritis', 'skin_irritation', 'none'] as const;
export type HealthSymptom = (typeof HEALTH_SYMPTOMS)[number];

export const HEALTH_CONSENT_VERSION = '2026-12';

/** A follow-up is accepted from 12 hours to 7 days after the session ended. */
export const FOLLOW_UP_WINDOW = { fromMs: 12 * 60 * 60 * 1000, toMs: 7 * 24 * 60 * 60 * 1000 } as const;

/** The daily job reminds users whose session ended 24 to 48 hours ago. */
export const REMINDER_WINDOW = { fromMs: 24 * 60 * 60 * 1000, toMs: 48 * 60 * 60 * 1000 } as const;
