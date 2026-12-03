---
feature: auth
title: Authentication
status: released
since: 0.1.0
task: 002
summary: Email + password sign-in with httpOnly cookie sessions, rotating refresh tokens stored hashed in Postgres, reuse detection and double-submit CSRF.
endpoints: POST /v1/auth/login, POST /v1/auth/refresh, POST /v1/auth/logout, GET /v1/auth/whoami
---

# Authentication

## Overview

Users (watermen, moderators, super admins) sign in with email and password. The session lives in httpOnly
cookies, never in JavaScript-readable storage. A short-lived access token (JWT, 15 min) is renewed with an
opaque refresh token that rotates on every use; replaying an already-rotated refresh token revokes the
whole session family. Decisions: workspace `contracts/decisions/0002-cookie-auth-csrf.md` (cookies, CSRF),
`0007` (user shape) and `0008` (free tier: refresh tokens in Postgres, in-memory rate limits, no Redis).

## Contract

- OpenAPI: workspace `contracts/openapi/auth.yaml` 2.0.0 - operations `login`, `refreshSession`, `logout`, `whoami`.
- Error codes: `INVALID_CREDENTIALS` (401, same body for unknown email and wrong password),
  `EMAIL_NOT_VERIFIED` (403) and `FORBIDDEN` (403, disabled account) - both only after a correct password,
  `UNAUTHENTICATED` (401), `CSRF_INVALID` (403), `VALIDATION_FAILED` (400 malformed JSON / 422),
  `RATE_LIMITED` (429 + `Retry-After`).

## How it works

```mermaid
sequenceDiagram
  participant B as Browser (rt-fe)
  participant A as et-be
  participant P as PostgreSQL
  B->>A: POST /v1/auth/login {email, password}
  A->>P: find user by email
  A->>A: bcrypt verify (dummy hash for unknown emails), status + email verified
  A->>P: insert refresh_tokens row (SHA-256 hash, new family)
  A-->>B: 200 {user} + Set-Cookie accessToken, refreshToken, csrfToken
  B->>A: any request (cookies + X-CSRF-Token on writes)
  A-->>B: 401 UNAUTHENTICATED when the access token expired
  B->>A: POST /v1/auth/refresh (single-flight, X-CSRF-Token)
  A->>P: find by hash; consumed -> revoke family (401); else mark rotated + insert successor
  A-->>B: 204 + new cookies, original request retried once
```

- Cookies (owned by `AuthController`): `accessToken` httpOnly, Lax, path `/`; `refreshToken` httpOnly, Strict,
  path `REFRESH_COOKIE_PATH` (default `/api/v1/auth`, the path the browser sees behind the proxy);
  `csrfToken` readable, Lax, path `/`. `Secure` in production. Lifetimes are relative (`Max-Age`).
- CSRF: double submit, enforced globally (app.ts) on POST/PUT/PATCH/DELETE; exempt list in
  `csrfMiddleware.ts` (login and the account routes that run before a session exists).
- Rate limits, in memory per client IP (one free instance, counters reset on restart): global 300 requests /
  15 min on everything after `/health` + `/ready` (app.ts); 100 / 15 min on every `/v1/auth` route and 10 FAILED
  login attempts / 15 min (successful sign-ins do not count), both declared in `authRoutes.ts`. `req.ip`
  depends on `TRUST_PROXY`.
- `authenticate()` verifies the JWT only (no database read); `GET /whoami` does one indexed read and answers
  401 if the user was deleted or disabled since.
- `organization` is `null` until task 010 adds memberships.

## Code map

| Layer | Files |
|---|---|
| Domain | `src/domain/entities/{User,RefreshToken}.ts`, `src/domain/interfaces/{IUserRepository,IUserReadRepository,IRefreshTokenRepository,IAccessTokenService,ISecureTokenGenerator,IPasswordHasher}.ts` |
| Use cases | `src/use-cases/auth/commands/{IssueSession,Login,RefreshSession,Logout}UseCase.ts`, `src/use-cases/auth/queries/GetCurrentUserUseCase.ts` |
| Infrastructure | `src/infrastructure/repositories/{PgUserRepository,PgUserReadRepository,PgRefreshTokenRepository}.ts`, `src/infrastructure/security/{JwtAccessTokenService,CryptoSecureTokenGenerator,BcryptPasswordHasher}.ts` |
| Interface | `src/interface/controllers/AuthController.ts`, `src/interface/routes/authRoutes.ts`, `src/interface/validation/authSchemas.ts`, `src/interface/presenters/CurrentUserPresenter.ts`, `src/interface/middlewares/{authenticate,csrf,rateLimit}Middleware.ts` |
| Composition | `src/modules/authModule.ts`, global pieces in `src/app.ts` |

## Data

- `users` (Prisma `User`): unique email, `display_name`, `platform_role`, `status`, `email_verified_at`, ...
- `refresh_tokens` (Prisma `RefreshToken`): `token_hash` (SHA-256 hex, unique), `family_id`, `expires_at`,
  `rotated_at`, `revoked_at`; cascade-deleted with the user. Raw tokens are never stored or logged.

## Configuration

`JWT_ACCESS_SECRET` (>= 32 chars; a placeholder is refused in production), `ACCESS_TOKEN_TTL_SECONDS` (900),
`REFRESH_TOKEN_TTL_DAYS` (30), `REFRESH_COOKIE_PATH` (`/api/v1/auth`), `COOKIE_SECURE`, `TRUST_PROXY`,
`CORS_ORIGINS` - see `docs/configuration.md`.

## Local accounts

`npm run db:seed-dev` (refuses `NODE_ENV=production`, idempotent) creates, all with the password
`neptune-dev-password`: `admin@neptune.local` (super_admin), `moderator@neptune.local` (moderator),
`waterman@neptune.local` (waterman) - all verified - and `unverified@neptune.local` (login answers
403 EMAIL_NOT_VERIFIED). Source: `src/modules/devUsers.ts`.

## Testing

- Unit: `tests/unit/{User,RefreshToken,Login,RefreshSession,Logout,GetCurrentUser}*.test.ts`, `securityAdapters.test.ts`.
- e2e: `tests/e2e/auth.routes.test.ts` (contract shape, cookies and flags, enumeration, CSRF, rotation, reuse,
  logout, rate limit); `hello.routes.test.ts` covers CSRF on another feature.
- Integration: `tests/integration/PgRefreshTokenRepository.test.ts`, `PgUserRepositories.test.ts`.

## Operational notes

- Log events: `auth.login`, `auth.logout`, `auth.refresh_reuse_detected` (warn - possible stolen token).
  Emails, passwords and tokens are never logged.
- Revoke a session family: `IRefreshTokenRepository.revokeFamily`. Revoke-all-for-user arrives with password
  change (task 003).
