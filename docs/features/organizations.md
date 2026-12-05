---
feature: organizations
title: Organizations (tenants)
status: released
since: 0.5.0
task: 010
summary: Associations and companies get a tenant (plan, regions, seats); admins invite analysts by email; members share the organization shell; row level security isolates tenants in Postgres.
endpoints: POST /v1/admin/organizations, GET /v1/admin/organizations, PUT /v1/admin/organizations/{slug}/regions, GET /v1/orgs/{orgSlug}, GET /v1/orgs/{orgSlug}/members, PATCH /v1/orgs/{orgSlug}/members/{userId}, DELETE /v1/orgs/{orgSlug}/members/{userId}, POST /v1/orgs/{orgSlug}/invites, DELETE /v1/orgs/{orgSlug}/invites/{inviteId}, POST /v1/org-invites/accept
---

# Organizations (tenants)

## Overview

Surfrider and similar associations (or paying companies) are **organizations** (ADR 0006). A super admin creates
one with a plan - `ngo_free` (every region, 25 seats), `pro` (1 region, 5 seats), `enterprise` (10 regions,
25 seats) - and its regions (country + first-level admin area, `*` = whole country). Regions decide which surf
sessions the organization's analytics and exports see (task 011). Members are `admin` or `analyst`; a user
belongs to at most one organization (v1). Admins invite by email; the invitee signs in (or registers with that
address) and opens the link `/org-invite#token=...`. Whoami and login return the membership
(`user.organization`), so the frontend can show the organization shell `/org/{slug}`.

## Rules

| Rule | Behavior |
|---|---|
| Unknown slug or non-member | the same 404 on every `/orgs/{orgSlug}` route (no tenant enumeration) |
| Super admin | may act on any organization; logged as `organization.super_admin_access` |
| Analyst | reads the organization and members; admin actions -> 403 FORBIDDEN |
| Seats | members + pending (unexpired) invites <= plan seats, else 409 `SEAT_LIMIT_REACHED`; a resend reuses the seat |
| Last admin | cannot be demoted, removed or leave -> 409 CONFLICT |
| Invite | 7 days, SHA-256 hash stored only, personal (session email must match -> else 403), single use; one pending invite per address (partial unique index) |
| One organization per user | accepting a second -> 409 CONFLICT (unique `organization_members.user_id`) |

## Row level security

Migration `20261204165433_organizations` enables and FORCES RLS on `organization_regions`,
`organization_members`, `organization_invites` and `export_audits`. Policy `tenant_isolation`: a row is visible
(and writable) when `app.organization_id` equals its organization, or `app.bypass_rls = 'on'`; `export_audits`
also allows rows without an organization (platform exports, task 008).

`src/infrastructure/database/tenantScope.ts`:

- `withTenant(prisma, orgId, fn)` - every tenant-scoped repository call (members, invites, regions), in a
  transaction that first runs `SELECT set_config('app.organization_id', $1, true)` (transaction-local, so it
  never leaks through the pool).
- `withRlsBypass(prisma, fn)` - the documented system paths only: the caller's membership (whoami, access
  check), super admin lists and creation, invite lookup by token and acceptance.

PostgreSQL never applies RLS to superusers or roles with BYPASSRLS. The integration test
`tests/integration/PgOrganizationRepository.test.ts` therefore switches to a plain role (`neptune_rls_probe`)
and proves: no setting -> no rows and inserts refused; tenant A setting -> only A; bypass -> every row.
UNVERIFIED: whether the production database role is subject to RLS (on Neon the owner role is not a superuser;
check `SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user` before relying on it).

## Code map

| Part | Files |
|---|---|
| Domain | `src/domain/constants/organizations.ts`, `src/domain/interfaces/IOrganizationRepository.ts`, `SEAT_LIMIT_REACHED` |
| Use cases | `src/use-cases/organizations/` (`organizationAccess.ts`, commands, queries) |
| Adapter | `src/infrastructure/repositories/PgOrganizationRepository.ts`, `src/infrastructure/database/tenantScope.ts` |
| HTTP | `organizationRoutes.ts`, `OrganizationController.ts`, `organizationAccessMiddleware.ts`, `OrganizationPresenter.ts`, `organizationSchemas.ts` |
| Email | `organizationInvite` copy in `src/infrastructure/services/emails/{en,fr}.json` |
| Docs | `src/docs/organizationDocs.ts` |

## Testing

- e2e `tests/e2e/organizations.routes.test.ts`: super admin, members, roles and last-admin invariant, invites,
  seats, acceptance, and the cross-tenant 404 on every `/orgs/{orgSlug}` route.
- integration `tests/integration/PgOrganizationRepository.test.ts`: repository + RLS (see above).
