/**
 * INTEGRATION  Organizations against Postgres (task 010): repository behavior (create, slug lookup, members,
 * seats, invite replace / accept / revoke, membership of a user) AND row level security. The dev database user
 * is a superuser, which PostgreSQL never subjects to RLS, so the RLS checks switch to a plain role
 * (`neptune_rls_probe`, NOLOGIN, created here) with SET LOCAL ROLE inside a transaction:
 * - no setting -> tenant tables return no rows, inserts are refused;
 * - app.organization_id = A -> only A's rows;
 * - app.bypass_rls = on -> every row.
 */
import { randomUUID } from 'node:crypto';
import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import { PgOrganizationRepository } from '../../src/infrastructure/repositories/PgOrganizationRepository';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is required for integration tests');
const database = createDatabase(url);
const prisma = database.prisma;
const repository = new PgOrganizationRepository(prisma);
const [orgA, orgB] = [randomUUID(), randomUUID()];
const [admin, analyst, invitee, outsider] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const users = [admin, analyst, invitee, outsider];
const now = new Date('2026-06-01T10:00:00Z');
const slug = (id: string) => `it-${id.slice(0, 8)}`;

beforeAll(async () => {
  await prisma.user.createMany({ data: users.map((id) => ({ id, email: `org-${id}@example.test`, displayName: 'Org IT', passwordHash: 'x' })) });
  await repository.create({ id: orgA, name: 'Org A', slug: slug(orgA), plan: 'pro', subscriptionStatus: 'none', createdAt: now }, [{ countryCode: 'FR', adminAreaCode: '64' }]);
  await repository.create({ id: orgB, name: 'Org B', slug: slug(orgB), plan: 'ngo_free', subscriptionStatus: 'none', createdAt: now }, []);
  await prisma.organizationMember.createMany({ data: [
    { organizationId: orgA, userId: admin, orgRole: 'admin' },
    { organizationId: orgA, userId: analyst, orgRole: 'analyst' },
    { organizationId: orgB, userId: outsider, orgRole: 'admin' },
  ] });
  await prisma.$executeRawUnsafe(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'neptune_rls_probe') THEN CREATE ROLE neptune_rls_probe NOLOGIN; END IF; END $$`);
  await prisma.$executeRawUnsafe('GRANT USAGE ON SCHEMA public TO neptune_rls_probe');
  await prisma.$executeRawUnsafe('GRANT SELECT, INSERT ON organization_members, organization_invites, organization_regions, export_audits TO neptune_rls_probe');
});

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
  await prisma.user.deleteMany({ where: { id: { in: users } } });
  await database.disconnect();
});

async function asProbe<T>(settings: string[], fn: (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    for (const statement of settings) await tx.$executeRawUnsafe(statement);
    await tx.$executeRawUnsafe('SET LOCAL ROLE neptune_rls_probe');
    return fn(tx);
  });
}

describe('PgOrganizationRepository', () => {
  it('finds by slug, lists members with names, counts seats and resolves a membership', async () => {
    expect(await repository.findBySlug(slug(orgA))).toMatchObject({ id: orgA, plan: 'pro', subscriptionStatus: 'none' });
    expect((await repository.listMembers(orgA)).map((member) => member.userId).sort()).toEqual([admin, analyst].sort());
    expect(await repository.getRegions(orgA)).toEqual([{ countryCode: 'FR', adminAreaCode: '64' }]);
    expect(await repository.countSeats(orgA, now)).toEqual({ members: 2, pendingInvites: 0, admins: 1 });
    expect(await repository.findMembershipOf(analyst)).toEqual({ id: orgA, slug: slug(orgA), name: 'Org A', orgRole: 'analyst' });
    expect(await repository.findMembershipOf(invitee)).toBeNull();
    expect(await repository.findMember(orgB, admin)).toBeNull();
    const summaries = await repository.listSummaries(200);
    expect(summaries.find((row) => row.id === orgA)).toMatchObject({ membersCount: 2, pendingInvitesCount: 0, regions: [{ countryCode: 'FR', adminAreaCode: '64' }] });
  });

  it('replaces a pending invite for the same email, accepts once, refuses a second organization', async () => {
    const invite = (tokenHash: string) => ({ id: randomUUID(), organizationId: orgA, email: `org-${invitee}@example.test`, orgRole: 'analyst' as const,
      tokenHash, expiresAt: new Date(now.getTime() + 86400000), acceptedAt: null, invitedBy: admin, createdAt: now });
    const first = invite('a'.repeat(64));
    const second = invite('b'.repeat(64));
    await repository.saveInvite(first);
    await repository.saveInvite(second);
    expect((await repository.listPendingInvites(orgA, now)).map((row) => row.id)).toEqual([second.id]);
    expect(await repository.findInviteByTokenHash('a'.repeat(64))).toBeNull();
    expect(await repository.countSeats(orgA, now)).toMatchObject({ pendingInvites: 1 });

    expect(await repository.acceptInvite(second.id, { organizationId: orgA, userId: invitee, orgRole: 'analyst' }, now)).toBe(true);
    expect(await repository.acceptInvite(second.id, { organizationId: orgA, userId: invitee, orgRole: 'analyst' }, now)).toBe(false);
    expect(await repository.findMembershipOf(invitee)).toMatchObject({ id: orgA });

    const elsewhere = { ...invite('c'.repeat(64)), organizationId: orgB };
    await repository.saveInvite(elsewhere);
    expect(await repository.acceptInvite(elsewhere.id, { organizationId: orgB, userId: invitee, orgRole: 'analyst' }, now)).toBe(false);
    expect((await repository.findInviteByTokenHash('c'.repeat(64)))?.acceptedAt).toBeNull(); // rolled back
    expect(await repository.deleteInvite(orgA, elsewhere.id)).toBe(false); // wrong tenant
    expect(await repository.deleteInvite(orgB, elsewhere.id)).toBe(true);
  });

  it('updates roles and removes members inside the tenant only', async () => {
    await repository.updateMemberRole(orgB, analyst, 'admin'); // wrong tenant: no effect
    expect((await repository.findMember(orgA, analyst))?.orgRole).toBe('analyst');
    await repository.updateMemberRole(orgA, analyst, 'admin');
    expect(await repository.countSeats(orgA, now)).toMatchObject({ admins: 2 });
    await repository.removeMember(orgA, invitee);
    expect(await repository.findMembershipOf(invitee)).toBeNull();
  });
});

describe('row level security (plain role)', () => {
  it('shows no tenant rows without a setting and refuses inserts', async () => {
    expect(await asProbe([], (tx) => tx.organizationMember.count({ where: { organizationId: { in: [orgA, orgB] } } }))).toBe(0);
    expect(await asProbe([], (tx) => tx.organizationRegion.count({ where: { organizationId: orgA } }))).toBe(0);
    await expect(asProbe([], (tx) => tx.organizationRegion.create({ data: { organizationId: orgA, countryCode: 'FR', adminAreaCode: '40' } }))).rejects.toThrow();
  });

  it('shows only the current tenant with app.organization_id, everything with app.bypass_rls', async () => {
    const scoped = await asProbe([`SELECT set_config('app.organization_id', '${orgA}', true)`], (tx) =>
      tx.organizationMember.findMany({ where: { organizationId: { in: [orgA, orgB] } }, select: { organizationId: true } }),
    );
    expect(new Set(scoped.map((row) => row.organizationId))).toEqual(new Set([orgA]));
    await expect(asProbe([`SELECT set_config('app.organization_id', '${orgA}', true)`], (tx) =>
      tx.organizationRegion.create({ data: { organizationId: orgB, countryCode: 'FR', adminAreaCode: '40' } }),
    )).rejects.toThrow();
    const all = await asProbe(["SELECT set_config('app.bypass_rls', 'on', true)"], (tx) =>
      tx.organizationMember.count({ where: { organizationId: { in: [orgA, orgB] } } }),
    );
    expect(all).toBe(3);
  });

  it('keeps platform export audits (no organization) writable without a tenant', async () => {
    const id = randomUUID();
    await asProbe([], (tx) => tx.exportAudit.create({ data: { id, format: 'csv', filters: {}, rowCount: 0 } }));
    await expect(asProbe([], (tx) => tx.exportAudit.create({ data: { id: randomUUID(), organizationId: orgA, format: 'csv', filters: {}, rowCount: 0 } }))).rejects.toThrow();
    await prisma.exportAudit.delete({ where: { id } });
  });
});
