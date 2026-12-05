/**
 * INTEGRATION  Health check-in adapters against Postgres (task 009): pending list (window, no follow-up, owner
 * only), upsert keeps one row per session, withdrawal purge, reminder candidates (consent, sent marker) and
 * expired token cleanup. Fixture times sit in 2001 so other rows in the dev database never match the windows.
 */
import { randomUUID } from 'node:crypto';
import { HealthFollowUp } from '../../src/domain/entities/HealthFollowUp';
import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import { PgDailyJobsRepository } from '../../src/infrastructure/repositories/PgDailyJobsRepository';
import { PgHealthFollowUpRepository } from '../../src/infrastructure/repositories/PgHealthFollowUpRepository';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is required for integration tests');
const database = createDatabase(url);
const followUps = new PgHealthFollowUpRepository(database.prisma);
const jobs = new PgDailyJobsRepository(database.prisma);
const spotId = randomUUID();
const owner = randomUUID();
const noConsent = randomUUID();
const [s1, s2, s3] = [randomUUID(), randomUUID(), randomUUID()];
const at = (iso: string) => new Date(iso);

afterAll(async () => {
  await database.prisma.surfSession.deleteMany({ where: { spotId } });
  await database.prisma.spot.deleteMany({ where: { id: spotId } });
  await database.prisma.user.deleteMany({ where: { id: { in: [owner, noConsent] } } });
  await database.disconnect();
});

beforeAll(async () => {
  await database.prisma.user.createMany({ data: [
    { id: owner, email: `hc-${owner}@example.test`, displayName: 'Owner', passwordHash: 'x', healthConsentAt: at('2001-01-01T00:00:00Z'), healthConsentVersion: 'v' },
    { id: noConsent, email: `hc-${noConsent}@example.test`, displayName: 'Nope', passwordHash: 'x' },
  ] });
  await database.prisma.spot.create({ data: { id: spotId, name: 'HC Fixture', city: 'Anglet', countryCode: 'FR', adminAreaCode: '64',
    lat: 43.5, lng: -1.5, timezone: 'Europe/Paris', seabed: 'sand', breakType: 'beach', status: 'verified' } });
  const session = (id: string, userId: string, endedAt: string) => ({ id, userId, spotId, startedAt: at(endedAt), endedAt: at(endedAt),
    durationMinutes: 60, productsUsed: [], pollutionLevel: 'none' as const, pollutionTypes: [], reviewStatus: 'not_flagged' as const });
  await database.prisma.surfSession.createMany({ data: [
    session(s1, owner, '2001-06-10T10:00:00Z'),
    session(s2, owner, '2001-06-01T10:00:00Z'),
    session(s3, noConsent, '2001-06-10T11:00:00Z'),
  ] });
});

it('lists pending sessions in the window, upserts one report per session and purges on withdrawal', async () => {
  const window = [at('2001-06-05T00:00:00Z'), at('2001-06-12T00:00:00Z')] as const;
  expect((await followUps.listPending(owner, ...window, 10)).map((item) => [item.surfSessionId, item.spotName])).toEqual([[s1, 'HC Fixture']]);
  expect(await followUps.findOwnedSession(noConsent, s1)).toBeNull();
  expect(await followUps.findOwnedSession(owner, s1)).toEqual({ id: s1, endedAt: at('2001-06-10T10:00:00Z') });

  await followUps.upsert(HealthFollowUp.create({ id: randomUUID(), surfSessionId: s1, userId: owner, symptoms: ['otitis'], reportedAt: at('2001-06-11T00:00:00Z') }));
  const second = await followUps.upsert(HealthFollowUp.create({ id: randomUUID(), surfSessionId: s1, userId: owner, symptoms: ['none'], reportedAt: at('2001-06-11T01:00:00Z') }));
  expect(second.props.symptoms).toEqual(['none']);
  expect(await database.prisma.healthFollowUp.count({ where: { userId: owner } })).toBe(1);
  expect(await followUps.listPending(owner, ...window, 10)).toEqual([]);

  expect(await followUps.deleteAllForUser(owner)).toBe(1);
  expect(await database.prisma.healthFollowUp.count({ where: { userId: owner } })).toBe(0);
});

it('finds reminder candidates with consent only and marks them once', async () => {
  const window = [at('2001-06-09T00:00:00Z'), at('2001-06-11T00:00:00Z')] as const;
  const candidates = await jobs.listReminderCandidates(...window, 50);
  expect(candidates).toEqual([{ surfSessionId: s1, userId: owner, email: `hc-${owner}@example.test`, displayName: 'Owner', spotName: 'HC Fixture' }]);
  expect(await jobs.markRemindersSent([s1], at('2001-06-11T12:00:00Z'))).toBe(1);
  expect(await jobs.markRemindersSent([s1], at('2001-06-11T13:00:00Z'))).toBe(0);
  expect(await jobs.listReminderCandidates(...window, 50)).toEqual([]);
});

it('deletes expired tokens only', async () => {
  const familyId = randomUUID();
  await database.prisma.refreshToken.createMany({ data: [
    { id: randomUUID(), userId: owner, familyId, tokenHash: randomUUID().replace(/-/g, '').padEnd(64, 'a'), expiresAt: at('2001-01-01T00:00:00Z') },
    { id: randomUUID(), userId: owner, familyId, tokenHash: randomUUID().replace(/-/g, '').padEnd(64, 'b'), expiresAt: at('2999-01-01T00:00:00Z') },
  ] });
  const result = await jobs.deleteExpiredTokens(at('2026-01-01T00:00:00Z'));
  expect(result.refreshTokens).toBeGreaterThanOrEqual(1);
  expect(await database.prisma.refreshToken.count({ where: { userId: owner } })).toBe(1);
});
