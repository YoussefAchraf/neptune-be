# Neptune - backend (et-be)

**Neptune API: surf spots and forecasts, the surf session logbook and anonymized water-quality data.
Production-grade REST API built on Express 5 and TypeScript, following Clean Architecture,
backed by PostgreSQL 16 (Prisma 7). Runs on free hosting (Render + Neon), without Redis (ADR 0008).**

![Node](https://img.shields.io/badge/node-22.x-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/typescript-5.9-3178C6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/express-5-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/postgresql-16-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/redis-7-DC382D?logo=redis&logoColor=white)
<!-- CI badge (set once the repository exists):
![CI](https://github.com/<org>/<repo>/actions/workflows/on-pull-request.yml/badge.svg?branch=dev) -->

## Table of contents

1. [Overview](#overview)
2. [Features](#features)
3. [API reference](#api-reference)
4. [Architecture](#architecture)
5. [Tech stack](#tech-stack)
6. [Getting started](#getting-started)
7. [Configuration](#configuration)
8. [Scripts](#scripts)
9. [Project structure](#project-structure)
10. [Testing](#testing)
11. [CI/CD and branching](#cicd-and-branching)
12. [Deployment](#deployment)
13. [Security](#security)
14. [Contributing](#contributing)
15. [Documentation](#documentation)

## Overview

et-be is the backend of the fs-reustemp full-stack workspace. It exposes a versioned JSON API under
`/v1`, consumed by the rt-fe single-page application through a same-origin reverse proxy.

- **Clean Architecture + SOLID + pragmatic CQRS**, enforced by lint: domain and use cases never depend on
  frameworks; commands go through entities, queries through read models. Guide: [docs/architecture.md](docs/architecture.md).
- **Working boilerplate**: `GET /v1/hello` returns a greeting plus users read from Postgres (seeded by
  `npm run db:seed` through a command use case) - every layer is exercised and tested.
- **Secure by default**: helmet, strict CORS, body limits, zod validation, presenters (field whitelists),
  generic 500s; cookie sessions, CSRF and rate limiting arrive with the auth feature (ADR 0002).
- **Operable**: structured logs with request ids, liveness and readiness probes, graceful shutdown,
  non-root container, Prisma Migrate.
- **Contract-first**: every endpoint implements an OpenAPI contract; the exported spec is checked in CI.

## Features

<!-- AUTO-GENERATED:FEATURES:START -->
<!-- Do not edit by hand: written by `npm run docs:readme` from docs/. -->

| Feature | Status | Since | Summary | Endpoints |
|---|---|---|---|---|
| [Authentication](docs/features/auth.md) | released | 0.1.0 | Email + password sign-in with httpOnly cookie sessions, rotating refresh tokens stored hashed in Postgres, reuse detection and double-submit CSRF. | `POST /v1/auth/login`<br>`POST /v1/auth/refresh`<br>`POST /v1/auth/logout`<br>`GET /v1/auth/whoami` |
| [Health check-ins and daily jobs](docs/features/health.md) | released | 0.5.0 | Opt-in health consent, a symptom check-in after each session, reminder emails and the daily jobs endpoint - all behind HEALTH_FEATURES_ENABLED. | `GET /v1/features`<br>`PUT /v1/account/health-consent`<br>`DELETE /v1/account/health-consent`<br>`GET /v1/health-follow-ups/pending`<br>`PUT /v1/health-follow-ups/{surfSessionId}`<br>`POST /v1/internal/jobs/daily` |
| [In-app assistant](docs/features/assistant.md) | released | 0.4.0 | Chat assistant limited to Neptune - spots, forecasts, the caller's own sessions and product facts - with function calling and guardrails. | `GET /v1/assistant`<br>`POST /v1/assistant/chat` |
| [Organization analytics and exports](docs/features/org-analytics.md) | released | 0.5.0 | Organizations see anonymized aggregates of the sessions in their regions (activity, exposure, spots map, products, pollution, health groups of 5+) and download CSV / GeoJSON exports. | `GET /v1/orgs/{orgSlug}/analytics/summary`<br>`GET /v1/orgs/{orgSlug}/analytics/spots`<br>`GET /v1/orgs/{orgSlug}/analytics/exposure-by-month`<br>`GET /v1/orgs/{orgSlug}/analytics/products`<br>`GET /v1/orgs/{orgSlug}/analytics/pollution`<br>`GET /v1/orgs/{orgSlug}/analytics/health`<br>`GET /v1/orgs/{orgSlug}/exports/surf-sessions.csv`<br>`GET /v1/orgs/{orgSlug}/exports/surf-sessions.geojson`<br>`GET /v1/orgs/{orgSlug}/analytics/advocacy` |
| [Organization billing](docs/features/billing.md) | released | 0.5.0 | Organization admins subscribe to the pro or enterprise plan through Stripe Checkout, manage it in the Stripe portal; webhooks mirror plan and status; a fake gateway makes the flow clickable without keys. | `GET /v1/orgs/{orgSlug}/billing`<br>`POST /v1/orgs/{orgSlug}/billing/checkout-session`<br>`POST /v1/orgs/{orgSlug}/billing/portal-session`<br>`POST /v1/webhooks/stripe` |
| [Organizations (tenants)](docs/features/organizations.md) | released | 0.5.0 | Associations and companies get a tenant (plan, regions, seats); admins invite analysts by email; members share the organization shell; row level security isolates tenants in Postgres. | `POST /v1/admin/organizations`<br>`GET /v1/admin/organizations`<br>`PUT /v1/admin/organizations/{slug}/regions`<br>`GET /v1/orgs/{orgSlug}`<br>`GET /v1/orgs/{orgSlug}/members`<br>`PATCH /v1/orgs/{orgSlug}/members/{userId}`<br>`DELETE /v1/orgs/{orgSlug}/members/{userId}`<br>`POST /v1/orgs/{orgSlug}/invites`<br>`DELETE /v1/orgs/{orgSlug}/invites/{inviteId}`<br>`POST /v1/org-invites/accept` |
| [Personal data export and account deletion](docs/features/gdpr.md) | released | 0.5.0 | Users download everything Neptune holds about them as JSON and delete their account; sign-in stops at once and a daily job erases the person 30 days later while sessions stay as anonymous statistics. | `GET /v1/account/export`<br>`POST /v1/account/deletion` |
| [Personal logbook summary](docs/features/logbook.md) | released | 0.5.0 | A signed-in surfer sees their own totals (sessions, minutes, spots, pollution reports), the last 12 months, their favourite spot and latest sessions - motivation to keep logging. | `GET /v1/surf-sessions/mine/summary` |
| [Pollution photos](docs/features/photos.md) | released | 0.5.0 | Session owners attach up to 3 browser-compressed pollution photos (WebP/JPEG, <= 300 kB) stored in Postgres; metadata is stripped, a byte budget caps storage, moderators of the region and super admins can view them. | `POST /v1/surf-sessions/{id}/photos`<br>`GET /v1/surf-sessions/{id}/photos`<br>`GET /v1/photos/{photoId}`<br>`DELETE /v1/photos/{photoId}` |
| [Spot submissions and moderation](docs/features/moderation.md) | released | 0.5.0 | Signed-in users suggest spots (pending until approved); moderators of a region approve spots and validate or reject flagged pollution reports, without seeing who reported them; super admins assign moderators to regions. | `POST /v1/spots`<br>`GET /v1/spots/submissions`<br>`GET /v1/moderation/scope`<br>`GET /v1/moderation/spots`<br>`POST /v1/moderation/spots/{id}/approve`<br>`POST /v1/moderation/spots/{id}/reject`<br>`GET /v1/moderation/surf-sessions`<br>`POST /v1/moderation/surf-sessions/{id}/validate`<br>`POST /v1/moderation/surf-sessions/{id}/reject`<br>`GET /v1/admin/moderators`<br>`POST /v1/admin/moderators`<br>`PUT /v1/admin/moderators/{userId}/regions` |
| [Spot water-quality signal](docs/features/spot-signal.md) | released | 0.5.0 | Public, anonymous community signal per verified spot - pollution reported in the last 72 hours, pollution and symptoms over 30 days (symptoms only from 5 reports) - plus the list of spots with recent reports for the map. | `GET /v1/spots/signals`<br>`GET /v1/spots/{spotId}/signal` |
| [Terminal version (curl)](docs/features/terminal.md) | in-progress | - | The site answers command-line clients with Neptune as text on 80 columns - home, spots, one spot (forecast + water quality), alerts, help, an animated wave - and an anonymous pollution report that shows on the web map at once. | `GET /v1/terminal/`<br>`GET /v1/terminal/spots`<br>`GET /v1/terminal/spots/{spot}`<br>`GET /v1/terminal/signals`<br>`GET /v1/terminal/help`<br>`GET /v1/terminal/wave`<br>`POST /v1/terminal/spots/{spot}/report` |

<!-- AUTO-GENERATED:FEATURES:END -->

Feature pages: [docs/features/](docs/features/). Release history: [CHANGELOG.md](CHANGELOG.md).

## API reference

<!-- AUTO-GENERATED:API:START -->
<!-- Do not edit by hand: written by `npm run docs:readme` from docs/. -->

| Method | Path | Summary | Auth | Operation |
|---|---|---|---|---|
| PATCH | `/v1/account` | Update the caller's profile | accessCookie | `updateProfile` |
| POST | `/v1/account/deletion` | Delete the caller's account (GDPR Art. 17) | accessCookie | `requestAccountDeletion` |
| POST | `/v1/account/email-verification` | Send a new verification link | public | `resendEmailVerification` |
| POST | `/v1/account/email-verification/confirm` | Verify the email address and sign in | public | `confirmEmailVerification` |
| GET | `/v1/account/export` | Download all personal data of the caller (GDPR Art. 15 / 20) | accessCookie | `exportAccountData` |
| PUT | `/v1/account/health-consent` | Opt in to health check-ins (GDPR Art. 9 explicit consent) | public | `grantHealthConsent` |
| DELETE | `/v1/account/health-consent` | Withdraw the health consent and delete every past check-in | public | `withdrawHealthConsent` |
| PUT | `/v1/account/password` | Change the caller's password | accessCookie | `changePassword` |
| POST | `/v1/account/password-reset` | Send a password reset link | public | `requestPasswordReset` |
| POST | `/v1/account/password-reset/confirm` | Set a new password with a reset token | public | `confirmPasswordReset` |
| POST | `/v1/account/register` | Create an account and send the verification email | public | `register` |
| GET | `/v1/admin/moderators` | Every moderator and their regions (super admin) | public | `listModerators` |
| POST | `/v1/admin/moderators` | Make a user a moderator of regions, by email (super admin) | public | `createModerator` |
| PUT | `/v1/admin/moderators/{userId}/regions` | Replace a moderator's regions (super admin) | public | `setModeratorRegions` |
| GET | `/v1/admin/organizations` | Every organization with regions and seats (super admin) | public | `listOrganizations` |
| POST | `/v1/admin/organizations` | Create an organization (super admin) | public | `createOrganization` |
| PUT | `/v1/admin/organizations/{slug}/regions` | Replace the regions of an organization (super admin) | public | `setOrganizationRegions` |
| GET | `/v1/assistant` | Is the assistant switched on | public | `getAssistantStatus` |
| POST | `/v1/assistant/chat` | One assistant answer about Neptune | public | `askAssistant` |
| POST | `/v1/auth/login` | Sign in with email and password | public | `login` |
| POST | `/v1/auth/logout` | Revoke the current session and clear auth cookies | public | `logout` |
| POST | `/v1/auth/refresh` | Rotate the refresh token and issue a new access token | refreshCookie | `refreshSession` |
| GET | `/v1/auth/whoami` | Return the authenticated user (session bootstrap) | accessCookie | `whoami` |
| GET | `/v1/features` | Public feature flags | public | `getFeatureFlags` |
| PUT | `/v1/health-follow-ups/{surfSessionId}` | Report how I felt after one of my sessions (one report per session, replaced on repeat) | public | `submitFollowUp` |
| GET | `/v1/health-follow-ups/pending` | My sessions ended 12 h - 7 days ago without a check-in | public | `listPendingFollowUps` |
| POST | `/v1/internal/jobs/daily` | Run the daily jobs (scheduler only) | jobsToken | `runDailyJobs` |
| GET | `/v1/moderation/scope` | The regions the caller moderates | public | `getModerationScope` |
| GET | `/v1/moderation/spots` | Spot queue of the caller's regions (oldest first) | public | `listModerationSpots` |
| POST | `/v1/moderation/spots/{id}/approve` | Approve a pending spot (it appears on the map) | public | `approveSpot` |
| POST | `/v1/moderation/spots/{id}/reject` | Reject a pending spot | public | `rejectSpot` |
| GET | `/v1/moderation/surf-sessions` | Flagged pollution reports of the caller's regions (oldest first) | public | `listModerationSurfSessions` |
| POST | `/v1/moderation/surf-sessions/{id}/reject` | Reject a flagged pollution report | public | `rejectSurfSession` |
| POST | `/v1/moderation/surf-sessions/{id}/validate` | Validate a flagged pollution report | public | `validateSurfSession` |
| POST | `/v1/org-invites/accept` | Join the organization of an invite (signed-in invitee) | public | `acceptOrganizationInvite` |
| GET | `/v1/orgs/{orgSlug}` | The organization shell: plan, status, regions, seats, my role | public | `getOrganization` |
| GET | `/v1/orgs/{orgSlug}/analytics/advocacy` | Year-round advocacy report: inside vs outside the bathing season (task 023) | public | `getAdvocacyReport` |
| GET | `/v1/orgs/{orgSlug}/analytics/exposure-by-month` | Sessions and exposure minutes per UTC month | public | `getAnalyticsExposureByMonth` |
| GET | `/v1/orgs/{orgSlug}/analytics/health` | Health check-ins per month (aggregates only) | public | `getAnalyticsHealth` |
| GET | `/v1/orgs/{orgSlug}/analytics/pollution` | Sessions per visible pollution level and type | public | `getAnalyticsPollution` |
| GET | `/v1/orgs/{orgSlug}/analytics/products` | Sessions per product used that day | public | `getAnalyticsProducts` |
| GET | `/v1/orgs/{orgSlug}/analytics/spots` | Per-spot aggregates with coordinates (map), most active first, max 500 | public | `getAnalyticsSpots` |
| GET | `/v1/orgs/{orgSlug}/analytics/summary` | Sessions, exposure, active spots, contributors, average crowd | public | `getAnalyticsSummary` |
| GET | `/v1/orgs/{orgSlug}/billing` | Plan, subscription status, seats, offers and provider mode | public | `getOrganizationBilling` |
| POST | `/v1/orgs/{orgSlug}/billing/checkout-session` | Start a hosted checkout for a paid plan (admins) | public | `createBillingCheckoutSession` |
| POST | `/v1/orgs/{orgSlug}/billing/portal-session` | Open the customer portal (admins) | public | `createBillingPortalSession` |
| GET | `/v1/orgs/{orgSlug}/exports/surf-sessions.csv` | Anonymized sessions as CSV (same columns as the platform export) | public | `exportOrganizationSessionsCsv` |
| GET | `/v1/orgs/{orgSlug}/exports/surf-sessions.geojson` | Anonymized sessions as a GeoJSON FeatureCollection (points at the spots) | public | `exportOrganizationSessionsGeojson` |
| POST | `/v1/orgs/{orgSlug}/invites` | Invite an email address (admins); emails a link /org-invite#token= | public | `inviteOrganizationMember` |
| DELETE | `/v1/orgs/{orgSlug}/invites/{inviteId}` | Revoke a pending invite (admins) | public | `revokeOrganizationInvite` |
| GET | `/v1/orgs/{orgSlug}/members` | Members (any member) and pending invites (admins only, else empty) | public | `listOrganizationMembers` |
| PATCH | `/v1/orgs/{orgSlug}/members/{userId}` | Change a member role (admins) | public | `changeOrganizationMemberRole` |
| DELETE | `/v1/orgs/{orgSlug}/members/{userId}` | Remove a member (admins) or leave (self) | public | `removeOrganizationMember` |
| GET | `/v1/photos/{photoId}` | The image bytes | public | `getPhoto` |
| DELETE | `/v1/photos/{photoId}` | Remove a photo of my surf session | public | `deletePhoto` |
| POST | `/v1/spots` | Suggest a new spot (pending until a moderator approves it) | public | `submitSpot` |
| GET | `/v1/spots/{spotId}/signal` | Community water-quality signal of one verified spot | public | `getSpotSignal` |
| GET | `/v1/spots/signals` | Verified spots with pollution reported in the last 72 hours | public | `listSpotSignals` |
| GET | `/v1/spots/submissions` | The spots I suggested and their review status | public | `listMySpotSubmissions` |
| GET | `/v1/surf-sessions/{id}/photos` | Photo metadata of a surf session | public | `listSessionPhotos` |
| POST | `/v1/surf-sessions/{id}/photos` | Add a pollution photo to my surf session (raw image body) | public | `uploadSessionPhoto` |
| GET | `/v1/surf-sessions/mine/summary` | My logbook summary | public | `getMyLogbookSummary` |
| GET | `/v1/terminal/` | Terminal home: name, pitch, commands, live counters | public | `terminalHome` |
| GET | `/v1/terminal/help` | Help: commands, how to report, options, privacy | public | `terminalHelp` |
| GET | `/v1/terminal/signals` | Spots with pollution reported in the last 72 hours | public | `terminalSignals` |
| GET | `/v1/terminal/spots` | Verified spots, numbered by name, with their 72-hour water status | public | `terminalSpots` |
| GET | `/v1/terminal/spots/{spot}` | One spot: now, 24-hour swell chart, 7-day outlook, water-quality signal | public | `terminalSpot` |
| POST | `/v1/terminal/spots/{spot}/report` | Anonymous quick pollution report on a verified spot | public | `terminalReport` |
| GET | `/v1/terminal/wave` | Animated wave, streamed for about 4.5 s (a still frame with color=0) | public | `terminalWave` |
| POST | `/v1/webhooks/stripe` | Stripe webhook (signature-verified, idempotent) | public | `receiveStripeWebhook` |

<!-- AUTO-GENERATED:API:END -->

Interactive documentation is served at `/api-docs` (spec at `/api-docs.json`) in non-production
environments. Error responses always use `{ "error": string, "code": string, "details"?: object }`;
lists use cursor pagination `{ "items": [], "nextCursor": string | null }`.

## Latest changes

<!-- AUTO-GENERATED:CHANGES:START -->
<!-- Do not edit by hand: written by `npm run docs:readme` from docs/. -->

**Unreleased (merged into dev)**

_Added_
- Terminal version (028): /v1/terminal/* text screens for curl (80 columns, ANSI colors, fr / en) - home,

**0.5.0 - 2026-12-05**

_Security_
- Photo upload (027): only a non-empty Buffer body reaches the image parsers (controller and use case), closing
_Changed_
- Exports (011): the platform CSV export shares the anonymizing stream of the organization exports.
- Organization analytics and exports (012): answer 402 SUBSCRIPTION_INACTIVE once a paid subscription is canceled.
_Added_
- Advocacy report (023): GET /v1/orgs/{orgSlug}/analytics/advocacy?year= - exposure, contributors, pollution
- Off-season impact (022): the logbook summary adds offSeasonSessions / offSeasonMinutes (outside the June-
- Spot water-quality signal (021): GET /v1/spots/signals and GET /v1/spots/{spotId}/signal - anonymous
- Logbook summary (016): GET /v1/surf-sessions/mine/summary - totals, last 12 UTC months, favourite spot and
- Pollution photos (015, ADR 0010): POST/GET /v1/surf-sessions/{id}/photos, GET/DELETE /v1/photos/{photoId};
- Moderation (014): POST /v1/spots (pending suggestions, 10/h) and GET /v1/spots/submissions; moderator
- Health check-ins (009): PUT/DELETE /v1/account/health-consent (withdrawal deletes past reports), GET
- Organizations (010): super admin tenant management (/v1/admin/organizations), organization shell, members,
- Organization analytics (011): GET /v1/orgs/{orgSlug}/analytics/{summary,spots,exposure-by-month,products,
- Billing (012): GET /v1/orgs/{orgSlug}/billing, admin checkout and portal sessions (Stripe SDK 23.2.0, or a fake
- GDPR (013): GET /v1/account/export (JSON attachment of every personal data section, 5 per hour) and POST

<!-- AUTO-GENERATED:CHANGES:END -->

## Architecture

```mermaid
flowchart LR
  Client["rt-fe (browser)"] -->|/api/v1| Proxy["nginx / Vite proxy"]
  Proxy -->|/v1| API["et-be: interface -> use cases -> domain"]
  API --> Infra["infrastructure adapters"]
  Infra --> PG[("PostgreSQL 16")]
  Infra --> RD[("Redis 7")]
```

| Layer | Responsibility |
|---|---|
| `domain/` | Entities, invariants, ports, error catalog - no framework code |
| `use-cases/` | One class per action, single `execute()` |
| `infrastructure/` | Prisma repositories, Redis, JWT, bcrypt, pino |
| `interface/` | Routes, controllers, middlewares, zod schemas, presenters |
| `modules/` + `app.ts` + `server.ts` | Composition root and process lifecycle |

Details: [docs/architecture.md](docs/architecture.md).

## Tech stack

| Concern | Choice |
|---|---|
| Runtime / language | Node.js 22, TypeScript 5.9 (strict, CommonJS build) |
| HTTP | Express 5, helmet, cors, cookie-parser, express-rate-limit + rate-limit-redis |
| Data | PostgreSQL 16, Prisma 7 (`prisma-client` generator, `@prisma/adapter-pg`), Prisma Migrate |
| Cache / sessions | Redis 7 (ioredis) |
| Auth | jsonwebtoken, bcrypt |
| Validation | zod |
| Logging | pino, pino-http |
| API docs | OpenAPI 3 + swagger-ui-express |
| Tests | Jest, ts-jest, supertest |
| Quality | ESLint 9 (typescript-eslint, boundaries, import), Prettier |
| Delivery | Docker (multi-stage, non-root), docker compose, GitHub Actions, GHCR, Trivy, CodeQL, gitleaks |

## Getting started

**Prerequisites:** Node.js 22 (`.nvmrc`), Docker with compose.

```bash
cp .env.example .env                 # then set real secrets
npm ci                               # installs dependencies + git hooks
npx prisma generate
docker compose up -d postgres redis
npm run db:deploy                    # apply the committed migrations
npm run db:seed                      # insert demo users (idempotent)
npm run dev                          # then: curl http://localhost:4000/v1/hello
```

## Configuration

Validated at boot by `src/config/env.ts`. Main variables: `DATABASE_URL`, `REDIS_URL`,
`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGINS`, `COOKIE_SECURE`, `COOKIE_DOMAIN`.
Full reference and local ports: [docs/configuration.md](docs/configuration.md).

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start with hot reload (nodemon + ts-node) |
| `npm run build` / `npm start` | Compile to `dist/` / run the compiled server |
| `npm run verify` | **Local pipeline** (lint, typecheck, tests, docs check) - run before every push |
| `npm run lint` / `npm run typecheck` | ESLint (zero warnings) / TypeScript |
| `npm test` (`test:unit`, `test:e2e`) / `npm run test:integration` | Jest: unit + e2e without a database / real-Postgres adapter tests |
| `npm run db:migrate` / `db:deploy` / `db:status` | Prisma Migrate (dev / deploy / status) |
| `npm run db:seed` | Insert the demo users (idempotent, refuses production) - `GET /v1/hello` reads them |
| `npm run db:provision-roles` | Least-privilege DB roles |
| `npm run docs:export` | Write `docs/openapi.json` from the OpenAPI definition |
| `npm run docs:readme` / `docs:check` | Regenerate / verify the generated README sections |

## Project structure

```
src/
  server.ts, app.ts       composition root (process, wiring)
  modules/                feature modules (one per feature) + registry
  config/                 environment loader
  domain/                 entities, ports, errors, constants
  use-cases/<feature>/    commands/ (write, via entities) and queries/ (read models)
  infrastructure/         database, repositories, security, cache, services, realtime (optional)
  interface/              controllers, routes, middlewares, validation, presenters
  docs/                   OpenAPI definition
prisma/                   schema + migrations
tests/                    unit, integration, e2e, smoke, fixtures, helpers
scripts/                  operational and documentation scripts
docs/                     architecture, configuration, feature pages, generated openapi.json
docker/                   database init scripts
```

## Testing

| Suite | Scope | Needs |
|---|---|---|
| `tests/unit` | Entities and use cases with in-memory doubles | nothing (`npm test`) |
| `tests/e2e` | HTTP routes through the real app (supertest) with in-memory adapters | nothing (`npm test`) |
| `tests/integration` | Postgres adapters (repositories) | migrated PostgreSQL (`npm run test:integration`) |

Conventions: [tests/README.md](tests/README.md).

## CI/CD and branching

- One branch per task: `feature/`, `fix/`, `refactor/`, `perf/`, `test/`, `docs/`, `chore/`, `ci/` from `dev`;
  `hotfix/` from `main`. Commits: `type(<task>): summary`.
- Push to a work branch: **verify** (lint, typecheck, tests with PostgreSQL + Redis, boundaries report,
  dependency audit, secret scan, OpenAPI drift, README docs check), then a PR into `dev` with auto-merge.
- Pull requests: verify + Docker build and Trivy scan. `main`: verify + image published to GHCR
  (`sha-<commit>`, `latest`, semver tags). Weekly CodeQL. `dev` -> `main` promotion is a manual workflow.

## Deployment

The runtime image runs `node --enable-source-maps dist/server.js` as a non-root user. Apply migrations
before starting new instances (`prisma migrate deploy`, the compose `migrate` service shows the pattern).
Probes: liveness `GET /health`, readiness `GET /ready`. Instances are stateless and scale horizontally.

## Security

Cookie-based sessions (no tokens in JavaScript), rotating refresh tokens with reuse detection, CSRF
double submit, per-concern rate limits, strict CORS allow-list, helmet, body size limits, zod validation,
presenter whitelists, parameterized SQL only, no secrets in code or logs, least-privilege database roles.
Report vulnerabilities privately to the repository owner.

## Contributing

1. Work from a task brief (`contracts/tasks/` in the workspace) on its branch.
2. Follow [docs/architecture.md](docs/architecture.md) (folders, naming, layering - lint-enforced) and copy
   the boilerplate file of the same kind.
3. Update the feature page in `docs/features/`, add a CHANGELOG line, run `npm run docs:readme`.
4. `npm run verify` must be green before pushing. No AI attribution in commits, branches or PRs.

## Documentation

| Document | Content |
|---|---|
| [docs/README.md](docs/README.md) | Documentation index |
| [docs/architecture.md](docs/architecture.md) | Layers, lifecycle, patterns, decisions |
| [docs/configuration.md](docs/configuration.md) | Environment variables, local services |
| [docs/features/](docs/features/) | One page per feature |
| [CHANGELOG.md](CHANGELOG.md) | Release history |

## License

Proprietary unless the owner adds a `LICENSE` file.
