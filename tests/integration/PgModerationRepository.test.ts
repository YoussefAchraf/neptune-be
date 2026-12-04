/**
 * INTEGRATION  Moderation storage against Postgres (task 014): region scope (and `*` = whole country) on both
 * queues, oldest-first keyset pages, conditional decisions (a second decision changes nothing), the unique
 * (country, city, name) as 'duplicate', moderator regions replaced and listed, and no user column on reports.
 * Data lives in the unused country code XQ so other tests' rows never match.
 */
import { randomUUID } from 'node:crypto';
import type { Spot } from '../../src/domain/entities/Spot';
import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import { PgModerationRepository } from '../../src/infrastructure/repositories/PgModerationRepository';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is required for integration tests');
const database = createDatabase(url);
const prisma = database.prisma;
const repository = new PgModerationRepository(prisma);
const moderatorId = randomUUID();
const surferId = randomUUID();
const at = (minute: number): Date => new Date(Date.UTC(2026, 5, 1, 10, minute));
const spot = (name: string, adminAreaCode: string, minute: number): Spot => ({
  id: randomUUID(), name, city: 'Testville', countryCode: 'XQ', adminAreaCode, lat: 43.5, lng: -1.5, timezone: 'Europe/Paris', seabed: 'sand',
  breakType: 'beach', status: 'pending', submittedBy: surferId, verifiedBy: null, createdAt: at(minute), updatedAt: at(minute),
});
const north = spot('North', 'N1', 1);
const south = spot('South', 'S1', 2);
const sessionIds = [randomUUID(), randomUUID()];

beforeAll(async () => {
  await prisma.user.createMany({ data: [
    { id: moderatorId, email: `mod-${moderatorId}@example.test`, displayName: 'Mod', passwordHash: 'x', platformRole: 'moderator' },
    { id: surferId, email: `surf-${surferId}@example.test`, displayName: 'Surfer', passwordHash: 'x' },
  ] });
});

afterAll(async () => {
  await prisma.surfSession.deleteMany({ where: { id: { in: sessionIds } } });
  await prisma.spot.deleteMany({ where: { countryCode: 'XQ' } });
  await prisma.user.deleteMany({ where: { id: { in: [moderatorId, surferId] } } });
  await database.disconnect();
});

it('stores submissions, pages the scoped spot queue and decides once', async () => {
  expect(await repository.createSpot(north)).toBe('created');
  expect(await repository.createSpot(south)).toBe('created');
  expect(await repository.createSpot({ ...north, id: randomUUID() })).toBe('duplicate');
  expect((await repository.listSubmittedBy(surferId, 10)).map((s) => s.name)).toEqual(['South', 'North']);

  const whole = [{ countryCode: 'XQ', adminAreaCode: '*' }];
  const first = await repository.listSpots('pending', whole, 1);
  expect(first.map((s) => s.name)).toEqual(['North']);
  const next = await repository.listSpots('pending', whole, 5, { createdAt: north.createdAt, id: north.id });
  expect(next.map((s) => s.name)).toEqual(['South']);
  expect(await repository.listSpots('pending', [{ countryCode: 'XQ', adminAreaCode: 'S1' }], 5)).toHaveLength(1);
  expect(await repository.listSpots('pending', [], 5)).toEqual([]);
  expect(await repository.findSpot(north.id, [{ countryCode: 'XQ', adminAreaCode: 'S1' }])).toBeNull();

  expect(await repository.decideSpot(north.id, 'verified', moderatorId, at(30))).toBe(true);
  expect(await repository.decideSpot(north.id, 'rejected', moderatorId, at(31))).toBe(false);
  expect(await repository.findSpot(north.id, null)).toMatchObject({ status: 'verified', verifiedBy: moderatorId });
});

it('queues flagged reports by region without user columns and reviews once', async () => {
  for (const [index, id] of sessionIds.entries()) {
    await prisma.surfSession.create({ data: { id, userId: surferId, spotId: index === 0 ? north.id : south.id, startedAt: at(40), endedAt: at(50), durationMinutes: 10,
      productsUsed: [], pollutionLevel: 'high', pollutionTypes: ['chemical'], reviewStatus: 'unreviewed', createdAt: at(40 + index) } });
  }
  const scoped = await repository.listSessions('unreviewed', [{ countryCode: 'XQ', adminAreaCode: 'N1' }], 10);
  expect(scoped.map((s) => s.id)).toEqual([sessionIds[0]]);
  expect(Object.keys(scoped[0] ?? {})).not.toContain('userId');
  expect(scoped[0]?.spot).toEqual({ id: north.id, name: 'North', city: 'Testville', countryCode: 'XQ', adminAreaCode: 'N1' });
  expect(await repository.reviewSession(sessionIds[0] as string, 'validated')).toBe(true);
  expect(await repository.reviewSession(sessionIds[0] as string, 'rejected')).toBe(false);
  expect((await repository.findSession(sessionIds[0] as string, null))?.reviewStatus).toBe('validated');
});

it('replaces moderator regions and lists moderators', async () => {
  await repository.replaceRegions(moderatorId, [{ countryCode: 'XQ', adminAreaCode: 'S1' }, { countryCode: 'XQ', adminAreaCode: 'N1' }]);
  await repository.replaceRegions(moderatorId, [{ countryCode: 'XQ', adminAreaCode: 'N1' }]);
  expect(await repository.regionsOf(moderatorId)).toEqual([{ countryCode: 'XQ', adminAreaCode: 'N1' }]);
  const listed = (await repository.listModerators()).find((m) => m.userId === moderatorId);
  expect(listed).toEqual({ userId: moderatorId, email: `mod-${moderatorId}@example.test`, displayName: 'Mod', regions: [{ countryCode: 'XQ', adminAreaCode: 'N1' }] });
});
