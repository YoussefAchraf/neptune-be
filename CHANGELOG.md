# Changelog

All notable changes to et-be. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [Semantic Versioning](https://semver.org/).

- Every task adds a line under **Unreleased** (Added / Changed / Fixed / Removed / Security), with its task id.
- The release task (when `dev` is promoted to `main`) renames **Unreleased** to the new version and date,
  sets `since:` on the released feature pages, and runs `npm run docs:readme`.

## [Unreleased]

## [0.6.1] - 2026-12-05

### Added
- Terminal at the backend root (030): curl on the backend URL gets the terminal screens (/, /spots, /spots/{spot},
  /signals, /help, /wave, POST /spots/{spot}/report) - the frontend is a Render static site and cannot route by
  client; a browser on those paths is redirected (302) to the matching web page under APP_BASE_URL (text kept
  while APP_BASE_URL is still local). /v1 and /health unchanged; CSRF never applies outside /v1.

## [0.6.0] - 2026-12-05

### Added
- Terminal version (028): /v1/terminal/* text screens for curl (80 columns, ANSI colors, fr / en) - home,
  numbered spots with water status, one spot (now, 24 h swell chart, 7-day outlook, water-quality signal),
  alerts, help, animated wave; anonymous quick pollution report (POST /v1/terminal/spots/{spot}/report, 5 per
  10 min, no user / IP / text stored) counted in the spot water-quality signal; table community_reports,
  purged after 90 days by the daily jobs. See docs/features/terminal.md.

## [0.5.0] - 2026-12-05

### Security
- Photo upload (027): only a non-empty Buffer body reaches the image parsers (controller and use case), closing
  CodeQL type-confusion alerts on the raw upload.

### Changed
- Exports (011): the platform CSV export shares the anonymizing stream of the organization exports.
- Organization analytics and exports (012): answer 402 SUBSCRIPTION_INACTIVE once a paid subscription is canceled.

### Added
- Advocacy report (023): GET /v1/orgs/{orgSlug}/analytics/advocacy?year= - exposure, contributors, pollution
  and suppressed-safe health inside vs outside the bathing season, top off-season spots (analytics.yaml 1.1.0).
- Off-season impact (022): the logbook summary adds offSeasonSessions / offSeasonMinutes (outside the June-
  September bathing season, domain/constants/bathingSeason.ts; surf-sessions.yaml 1.2.0).
- Spot water-quality signal (021): GET /v1/spots/signals and GET /v1/spots/{spotId}/signal - anonymous
  pollution reports (72 h, 30 days) and symptoms from 5 reports; rejected sessions excluded (spots.yaml 1.2.0).
- Logbook summary (016): GET /v1/surf-sessions/mine/summary - totals, last 12 UTC months, favourite spot and
  the 5 latest sessions of the caller (contract surf-sessions.yaml 1.1.0).
- Pollution photos (015, ADR 0010): POST/GET /v1/surf-sessions/{id}/photos, GET/DELETE /v1/photos/{photoId};
  session_photos (bytea), magic-byte + header checks, Exif/XMP/IPTC stripped, 3 per session, 300 kB, budget
  PHOTO_STORAGE_BUDGET_MB (409 PHOTO_STORAGE_FULL), ETag/304; photos queue the session for moderation, appear
  in the moderator view and the GDPR export, and are deleted by the purge. Bodies above a parser limit now
  answer 413 PAYLOAD_TOO_LARGE instead of 500.
- Moderation (014): POST /v1/spots (pending suggestions, 10/h) and GET /v1/spots/submissions; moderator
  regions (moderator_regions); /v1/moderation scope, spot queue (approve/reject) and flagged pollution report
  queue (validate/reject, no user identity), keyset pages, audit logs; super admin /v1/admin/moderators.
- Health check-ins (009): PUT/DELETE /v1/account/health-consent (withdrawal deletes past reports), GET
  /v1/health-follow-ups/pending, PUT /v1/health-follow-ups/{surfSessionId}, public GET /v1/features, all behind
  HEALTH_FEATURES_ENABLED (404 when off). POST /v1/internal/jobs/daily (Bearer JOBS_TOKEN): idempotent reminder
  emails 24-48 h after a session and expired token cleanup; `npm run jobs:daily`; manual-only daily workflow.
- Organizations (010): super admin tenant management (/v1/admin/organizations), organization shell, members,
  roles and invites under /v1/orgs/{orgSlug} (unknown slug and non-member -> same 404), POST
  /v1/org-invites/accept, invite emails (EN / FR), seat limits per plan (new code SEAT_LIMIT_REACHED), whoami and
  login return the membership, and forced row level security on tenant tables (withTenant / withRlsBypass).
- Organization analytics (011): GET /v1/orgs/{orgSlug}/analytics/{summary,spots,exposure-by-month,products,
  pollution,health} over the organization regions (health months under 5 reports suppressed) and anonymized
  exports surf-sessions.csv / .geojson audited with the organization; index surf_sessions(started_at);
  `npm run db:seed-load` (dev load data).
- Billing (012): GET /v1/orgs/{orgSlug}/billing, admin checkout and portal sessions (Stripe SDK 23.2.0, or a fake
  gateway without STRIPE_SECRET_KEY), signature-verified idempotent POST /v1/webhooks/stripe mirroring plan and
  status (stripe_events), new code SUBSCRIPTION_INACTIVE, STRIPE_* configuration.
- GDPR (013): GET /v1/account/export (JSON attachment of every personal data section, 5 per hour) and POST
  /v1/account/deletion (password, last-admin rule, sessions revoked, confirmation email); sign-in answers 403
  ACCOUNT_DELETED (new code); daily job step accountPurge erases users 30 days after the request (admin handed
  over, sessions kept anonymous).

## [0.4.0] - 2026-12-04

### Added
- In-app assistant (020): GET /v1/assistant and POST /v1/assistant/chat. Answers about Neptune only, with function
  calling over verified spots, spot forecasts and the caller's own sessions; deterministic guard for code and
  injection requests; anonymous callers get public data only; per-IP limits; new error code ASSISTANT_UNAVAILABLE.

## [0.3.1] - 2026-12-04

### Fixed
- Spot seed (004): one INSERT ... ON CONFLICT DO NOTHING instead of 42 upserts in a transaction, which exceeded the 5 s transaction timeout against Neon (P2028).

## [0.3.0] - 2026-12-03

### Added
- Account endpoints (003): register, email verification (resend + confirm, signs in), password reset (request + confirm, revokes sessions), profile update, password change; per-IP and per-email rate limits; no user enumeration.
- Spots catalog (004): spots table, GET /v1/spots (bbox, accent-insensitive q) and GET /v1/spots/{id}; 42 curated FR/ES/PT/GB spots (`npm run db:seed-spots`, idempotent).
- Spot forecast (005): GET /v1/spots/{id}/forecast from Open-Meteo marine + weather (5 s timeout), spot_forecasts cache refreshed lazily after 3 h, stale fallback, 503 FORECAST_UNAVAILABLE.
- Surf sessions API (006): POST /v1/surf-sessions, GET /v1/surf-sessions/mine (keyset), GET and PATCH /v1/surf-sessions/{id}; spot-local times converted to UTC (DST-safe), duration derived, forecast copied at creation, moderation flag rule.
- Basic CSV export (008): GET /v1/admin/exports/surf-sessions.csv (super admin), streamed, pseudonymized, hour-rounded times, formula-injection guard, export_audits row.

### Removed
- Hello demo slice (004): routes, use cases, docs and the greetings table (migration drop_greetings).

## [0.2.0] - 2026-12-03

### Added
- Account foundations, part 1 (003): no HTTP route yet - email_tokens table (hashed, single-use verify/reset tokens), account use cases (register, email verification, password reset, profile, change password), SMTP account mailer (nodemailer; Mailpit locally, Brevo in production) with fr/en templates, mail settings (APP_BASE_URL, SMTP_*, MAIL_FROM).

## [0.1.0] - 2026-12-03

### Added
- Authentication (002): POST /v1/auth/login, /refresh, /logout and GET /v1/auth/whoami per contracts/openapi/auth.yaml 2.0.0 - httpOnly cookie sessions, 15-min JWT access token, rotating refresh tokens stored as SHA-256 hashes in Postgres (refresh_tokens) with reuse detection, global double-submit CSRF, in-memory rate limits (global 300 / 15 min, login 10 failed / 15 min), no user enumeration; `npm run db:seed-dev` local accounts (one per role + one unverified, refuses production). User reshaped per ADR 0007 (displayName, platformRole, email verification, sport, region).

### Security
- Security hardening: GitHub Actions pinned to commit SHAs; README table escaping fixed (CodeQL); SECURITY.md; squash merges into dev. effect 3.22.5 + minimatch 11 overrides; typecheck generates the Prisma client first (fresh clones).

### Changed
- Rebranded to Neptune (package `neptune-be`, README); production runs without the hello demo routes and demo seed (`demo_mode = false` in tf-render) - the hello slice stays in the code as the reference shape until task 004 (001).
- Hello template, write path: POST /v1/hello stores a Greeting (new greetings table, migration add_greetings) and answers "hello <name>"; GET /v1/hello also lists recent greetings.
- README: generated "Latest changes" section from this CHANGELOG.
- Self-configuring container: docker/entrypoint.sh runs `prisma migrate deploy` before the server (MIGRATE_ON_START); SEED_DEMO_DATA=true seeds the demo users at boot; `prisma` CLI moved to dependencies; production wiring shared by server and scripts (modules/productionDependencies.ts).
- src/ placeholders replaced by a working boilerplate slice: GET /v1/hello returns a greeting plus users read from Postgres (User table, init migration, `npm run db:seed` through CreateUserUseCase). Shows Clean Architecture, SOLID and pragmatic CQRS (commands/ + queries/, write and read ports and repositories) in every layer; folder-by-folder guide in docs/architecture.md.
- `npm test` runs unit + e2e without a database; `npm run test:integration` (real Postgres) also runs in CI. `db:seed-admin` replaced by `db:seed`.

### Fixed
- Prisma client generated with extensionless imports (`importFileExtension = ""`): `npm run dev`, `db:seed` and every ts-node script failed with "Cannot find module ./internal/class.js" (002).
- Pilot task 001: lint allowed no composition-root file -> file import (server.ts -> app.ts); CI test job now applies Prisma migrations before tests; compose host ports configurable (POSTGRES_HOST_PORT / REDIS_HOST_PORT); env/errorHandler/PinoLogger headers aligned with docs/configuration.md and the installed packages.
- First real CI run (pilot project): Trivy action tag v0.36.0; Dependabot targets dev and ignores Node majors; Docker install step failed on the prepare hook (git-hooks.mjs now copied into the image).
- Lockfiles written on Windows broke npm ci on Linux CI: new `npm run lock:sync` (Linux lockfile via Docker, then npm ci); the pre-push hook checks the lockfile with the CI npm (10.9.8) on every push.
- Own .gitattributes (LF everywhere; CHANGELOG union merge) - Windows checkouts no longer rewrite every line.
- ESLint boundaries: single files classified with file descriptors (plugin 7); no-console enforced in src/; stricter ts-comment rule.
- Node engine floor 22.22.2 (dev dependencies require it).

### Added
- Git hooks installed by npm install (commit format, no AI attribution, no secrets/.env/BOM, branch naming, CHANGELOG line, lockfile sync, up to date with dev, local pipeline before push) and a unified policy check (no file-wide lint disables, no .only/.skip tests, no BOM).
- CI: verify on every push to dev (on-dev-push.yml); policy job.
- Template baseline: Clean Architecture skeleton with documented placeholders for the auth reference slice,
  Prisma 7 + PostgreSQL 16, Redis 7, Docker multi-stage image, CI (verify, CodeQL, Docker build + Trivy),
  generated README sections from `docs/`.
