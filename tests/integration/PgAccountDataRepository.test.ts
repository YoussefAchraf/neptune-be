/**
 * INTEGRATION  GDPR data against Postgres (task 013): the export reads sessions (with the conditions copy),
 * check-ins, the membership (RLS bypass) and submitted spots; the purge deletes follow-ups, membership and user,
 * hands the admin role to the oldest other member, keeps sessions with user_id NULL, and is a no-op for a user
 * whose deletion is not old enough or who is already gone.
 */
import { randomUUID } from 'node:crypto';
import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import { withRlsBypass } from '../../src/infrastructure/database/tenantScope';
import { PgAccountDataRepository } from '../../src/infrastructure/repositories/PgAccountDataRepository';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is required for integration tests');
const database = createDatabase(url);
const prisma = database.prisma;
const repository = new PgAccountDataRepository(prisma);
const [leaver, colleague, recent] = [randomUUID(), randomUUID(), randomUUID()];
const [spotId, sessionId, orgId] = [randomUUID(), randomUUID(), randomUUID()];
const requestedAt = new Date('2026-01-01T00:00:00Z');
const cutoff = new Date('2026-01-31T00:00:00Z');

beforeAll(async () => {
  await prisma.user.createMany({ data: [
    { id: leaver, email: `gdpr-${leaver}@example.test`, displayName: 'Leaver', passwordHash: 'x', deletionRequestedAt: requestedAt },
    { id: colleague, email: `gdpr-${colleague}@example.test`, displayName: 'Colleague', passwordHash: 'x' },
    { id: recent, email: `gdpr-${recent}@example.test`, displayName: 'Recent', passwordHash: 'x', deletionRequestedAt: new Date('2026-02-10T00:00:00Z') },
  ] });
  await prisma.spot.create({ data: { id: spotId, name: 'GDPR Fixture', city: 'Anglet', countryCode: 'FR', adminAreaCode: '64', lat: 43.5, lng: -1.5,
    timezone: 'Europe/Paris', seabed: 'sand', breakType: 'beach', status: 'verified', submittedBy: leaver } });
  await prisma.surfSession.create({ data: { id: sessionId, userId: leaver, spotId, startedAt: requestedAt, endedAt: requestedAt, durationMinutes: 45,
    productsUsed: ['sunscreen'], pollutionLevel: 'low', pollutionTypes: ['debris'], reviewStatus: 'not_flagged', forecastAtSession: { waveHeightM: 1.2 } } });
  await prisma.healthFollowUp.create({ data: { id: randomUUID(), surfSessionId: sessionId, userId: leaver, symptoms: ['otitis'], reportedAt: requestedAt } });
  await prisma.organization.create({ data: { id: orgId, name: 'GDPR Org', slug: `it-gdpr-${orgId.slice(0, 8)}`, plan: 'pro' } });
  await withRlsBypass(prisma, (tx) => tx.organizationMember.createMany({ data: [
    { organizationId: orgId, userId: leaver, orgRole: 'admin', createdAt: new Date('2025-01-01T00:00:00Z') },
    { organizationId: orgId, userId: colleague, orgRole: 'analyst', createdAt: new Date('2025-02-01T00:00:00Z') },
  ] }));
});

afterAll(async () => {
  await prisma.surfSession.deleteMany({ where: { id: sessionId } });
  await prisma.spot.deleteMany({ where: { id: spotId } });
  await prisma.organization.deleteMany({ where: { id: orgId } });
  await prisma.user.deleteMany({ where: { id: { in: [leaver, colleague, recent] } } });
  await database.disconnect();
});

it('exports sessions, check-ins, membership and submitted spots', async () => {
  const data = await repository.exportFor(leaver);
  expect(data.surfSessions).toEqual([expect.objectContaining({ id: sessionId, spot: { id: spotId, name: 'GDPR Fixture', city: 'Anglet' }, durationMinutes: 45, forecastAtSession: { waveHeightM: 1.2 } })]);
  expect(data.healthFollowUps).toEqual([{ surfSessionId: sessionId, symptoms: ['otitis'], reportedAt: requestedAt }]);
  expect(data.membership).toMatchObject({ organization: { name: 'GDPR Org' }, orgRole: 'admin' });
  expect(data.spotSubmissions).toEqual([{ id: spotId, name: 'GDPR Fixture', createdAt: expect.any(Date) }]);
});

it('purges only due users, hands the admin role over and keeps the anonymous session', async () => {
  const due = await repository.listDueForPurge(cutoff, 100);
  expect(due).toContain(leaver);
  expect(due).not.toContain(recent);
  expect(await repository.purge(recent, cutoff)).toBe('missing');

  expect(await repository.purge(leaver, cutoff)).toBe('purged');
  expect(await prisma.user.findUnique({ where: { id: leaver } })).toBeNull();
  expect(await prisma.healthFollowUp.count({ where: { surfSessionId: sessionId } })).toBe(0);
  expect(await prisma.surfSession.findUnique({ where: { id: sessionId }, select: { userId: true, durationMinutes: true } })).toEqual({ userId: null, durationMinutes: 45 });
  expect(await prisma.spot.findUnique({ where: { id: spotId }, select: { submittedBy: true } })).toEqual({ submittedBy: null });
  const members = await withRlsBypass(prisma, (tx) => tx.organizationMember.findMany({ where: { organizationId: orgId }, select: { userId: true, orgRole: true } }));
  expect(members).toEqual([{ userId: colleague, orgRole: 'admin' }]);
  expect(await repository.purge(leaver, cutoff)).toBe('missing');
});
