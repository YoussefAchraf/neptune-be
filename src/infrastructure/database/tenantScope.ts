/**
 * LAYER    infrastructure/database
 * ROLE     Row level security scopes (task 010, migration 20261204165433_organizations). Tenant-owned tables
 *          (organization_regions, organization_members, organization_invites, export_audits) have FORCED RLS:
 *          a row is visible only when the transaction set `app.organization_id` to its organization, or
 *          `app.bypass_rls = 'on'`.
 *          - withTenant(prisma, orgId, fn): every org-scoped repository call (members, invites, regions).
 *          - withRlsBypass(prisma, fn): the documented system paths only - slug resolution, the caller's
 *            membership (whoami, access check), super admin lists, invite acceptance by token, the GDPR
 *            export and erasure purge (task 013).
 * RULES    set_config(..., true) is transaction-local, so the setting can never leak to another request through
 *          the connection pool. A query on these tables outside both scopes returns no rows (proved in
 *          tests/integration/PgOrganizationRepository.test.ts). Superusers and BYPASSRLS roles skip RLS
 *          entirely (PostgreSQL rule): the guarantee holds for a normal application role.
 */
import type { Prisma, PrismaClient } from '../../generated/prisma/client';

export type TenantTx = Prisma.TransactionClient;

export async function withTenant<T>(prisma: PrismaClient, organizationId: string, fn: (tx: TenantTx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.organization_id', ${organizationId}, true)`;
    return fn(tx);
  });
}

export async function withRlsBypass<T>(prisma: PrismaClient, fn: (tx: TenantTx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.bypass_rls', 'on', true)`;
    return fn(tx);
  });
}
