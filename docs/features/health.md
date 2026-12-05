---
feature: health
title: Health check-ins and daily jobs
status: released
since: 0.5.0
task: 009
summary: Opt-in health consent, a symptom check-in after each session, reminder emails and the daily jobs endpoint - all behind HEALTH_FEATURES_ENABLED.
endpoints: GET /v1/features, PUT /v1/account/health-consent, DELETE /v1/account/health-consent, GET /v1/health-follow-ups/pending, PUT /v1/health-follow-ups/{surfSessionId}, POST /v1/internal/jobs/daily
---

# Health check-ins and daily jobs

## Overview

Symptom reports are special-category data (GDPR Art. 9). A user first gives explicit consent (the frontend shows
the consent text of version `HEALTH_CONSENT_VERSION`), then reports, once per session, how they felt 12 hours to
7 days after it ended: `otitis`, `gastroenteritis`, `skin_irritation`, or `none` (alone). Withdrawing the consent
deletes every past report (Q-008 b). The whole feature is behind `HEALTH_FEATURES_ENABLED` (false in production
until the DPIA review): when off, every health route answers 404 like an unknown route and `GET /v1/features`
reports `health: false`.

## Rules

| Rule | Where |
|---|---|
| Consent version must match the current text (422) | `GrantHealthConsentUseCase` |
| Report needs consent (403 `CONSENT_REQUIRED`), own session (404), window 12 h - 7 days (422) | `SubmitFollowUpUseCase` |
| Symptoms: non-empty, distinct, known, `none` alone | `HealthFollowUp` entity |
| One report per session; a second PUT replaces the symptoms | unique `surf_session_id`, upsert |
| Withdrawal deletes all reports, then clears the consent | `WithdrawHealthConsentUseCase` |
| Logs carry user and session ids only, never symptoms | use cases |

## Daily jobs

ADR 0008 forbids an in-process scheduler: `POST /v1/internal/jobs/daily` runs the jobs when called with
`Authorization: Bearer <JOBS_TOKEN>` (constant-time compare, 401 when unset, CSRF-exempt, 10 calls per hour).

1. Health reminders (when the feature is on): sessions that ended 24-48 hours ago, whose user consented and is
   active, with no report and no reminder yet. Each reminder is marked sent right after its email leaves, so a
   second run sends nothing; a failed email is retried by the next run.
2. Expired refresh and email tokens are deleted.
3. Later steps plug in through `dailyJobSteps()` in `modules/healthCheckInModule.ts` (task 013 account purge).

Locally: `npm run jobs:daily` (calls the compose stack through nginx with the local token). Production:
`.github/workflows/daily-jobs.yml`, manual dispatch only until the owner sets the `JOBS_TOKEN` secret, the
`JOBS_URL` variable and uncomments the schedule.

## Code map

| Part | Files |
|---|---|
| Domain | `domain/constants/health.ts`, `domain/entities/HealthFollowUp.ts`, `User` consent methods, ports `IHealthFollowUpRepository`, `IDailyJobsRepository` |
| Use cases | `use-cases/account/commands/{Grant,Withdraw}HealthConsentUseCase.ts`, `use-cases/health/**`, `use-cases/jobs/commands/RunDailyJobsUseCase.ts` |
| Adapters | `PgHealthFollowUpRepository`, `PgDailyJobsRepository`, reminder email in `SmtpAccountMailer` + `emails/{fr,en}.json` |
| HTTP | `interface/routes/healthCheckInRoutes.ts`, `HealthCheckInController`, `featureFlagMiddleware`, `jobsTokenMiddleware`, `modules/healthCheckInModule.ts` |
| Data | migration `*_health_follow_ups` (table `health_follow_ups`, enum `health_symptom`); reminder query uses `surf_sessions_reminder_idx` |

## Testing

`tests/e2e/health-check-in.routes.test.ts` (flags, consent, window, ownership, upsert, withdrawal, CSRF, flag off,
jobs token and idempotent reminders), `tests/unit/HealthCheckIn.test.ts` (entity, consent, retry of a failed
reminder), `tests/integration/PgHealthCheckIn.test.ts` (both Pg adapters).
