---
feature: gdpr
title: Personal data export and account deletion
status: released
since: 0.5.0
task: 013
summary: Users download everything Neptune holds about them as JSON and delete their account; sign-in stops at once and a daily job erases the person 30 days later while sessions stay as anonymous statistics.
endpoints: GET /v1/account/export, POST /v1/account/deletion
---

# Personal data export and account deletion

## Overview

GDPR rights for watermen (Art. 15 / 20 access and portability, Art. 17 erasure), contract
`contracts/openapi/account.yaml` 1.1.0.

- `GET /account/export` (signed in, 5 per hour per user): JSON attachment `neptune-account-export.json` with
  the profile (whoami shape), surf sessions (spot, times, crowd, products, pollution, notes, conditions copy,
  review status), health check-ins, consents, email verification time, organization membership and submitted
  spots. Never the password hash or any token.
- `POST /account/deletion` `{password}` (signed in, CSRF): wrong password 422
  `password: validation.currentPassword`; the only admin of an organization that has other members 409 (name
  another admin first; a sole member may leave and the organization stays for the super admin). Then
  `deletionRequestedAt` is set, every refresh token revoked, the session cookies cleared (202) and a
  confirmation email sent with the purge day (language from `Accept-Language`, French by default). Sign-in
  answers 403 `ACCOUNT_DELETED`; refresh 401; health reminders skip the account.
- Daily job step `accountPurge` (`POST /v1/internal/jobs/daily`, `npm run jobs:daily`): users whose deletion
  is 30+ days old are erased one transaction each (batches of 50, max 1000 per run): health check-ins and
  membership deleted (when the user was the last admin, the oldest other member becomes admin), then the user
  row (refresh / email tokens cascade; surf sessions, submitted spots, export audits and invites keep their
  data with a NULL user). A failing user is logged and retried next day.

## Code map

| Part | Files |
|---|---|
| Domain | `User.requestDeletion()` / `isDeletionRequested`, `AppError.accountDeleted()` (new code ACCOUNT_DELETED) |
| Port / adapter | `src/domain/interfaces/IAccountDataRepository.ts`, `src/infrastructure/repositories/PgAccountDataRepository.ts` |
| Use cases | `src/use-cases/account/queries/ExportAccountDataUseCase.ts`, `commands/RequestAccountDeletionUseCase.ts`, `commands/PurgeDeletedAccountsUseCase.ts` (daily step); Login / Refresh refuse pending deletions |
| HTTP | `accountRoutes.ts` (`/export`, `/deletion`), `AccountController.ts`, `accountSchemas.ts` |
| Email | `IAccountMailer.sendAccountDeletionScheduled`, `accountEmailTemplates.ts`, `emails/{en,fr}.json` |
| Job wiring | `src/modules/healthCheckInModule.ts` `dailyJobSteps()` |

## Local acceptance

Request a deletion, then in the dev database move it back:
`UPDATE users SET deletion_requested_at = now() - interval '31 days' WHERE email = '...';` and run
`npm run jobs:daily`: the user is gone, their sessions remain with `user_id` NULL.

## Testing

e2e `tests/e2e/gdpr.routes.test.ts` (export sections, attachment, no secrets, rate limit; deletion password,
CSRF, cookies cleared, refresh / login refused, email; last-admin 409; purge at day 31 with admin handover and
idempotence). Integration `tests/integration/PgAccountDataRepository.test.ts` (export read, purge in Postgres
with SET NULL sessions and spots, admin handover, not-yet-due users untouched).
