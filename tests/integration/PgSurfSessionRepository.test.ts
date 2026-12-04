/**
 * INTEGRATION  Owner scoping, tied keysets and edit persistence.
 */
import { randomUUID } from 'node:crypto';
import { SurfSession } from '../../src/domain/entities/SurfSession';
import type { SessionContent } from '../../src/domain/entities/SurfSession';
import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import { PgSurfSessionRepository } from '../../src/infrastructure/repositories/PgSurfSessionRepository';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is required for integration tests');
const database = createDatabase(url);
const repository = new PgSurfSessionRepository(database.prisma);
const spotId = randomUUID();
const userId = randomUUID();
const other = randomUUID();
const now = new Date('2026-12-03T15:00:00Z');
const content: SessionContent = { spotId, startedAt: new Date('2026-12-03T12:00:00Z'), endedAt: new Date('2026-12-03T13:00:00Z'),
  swimmersCount: null, watermenCount: 2, fishingBoatsCount: null, leisureBoatsCount: null, sailingBoatsCount: null,
  productsUsed: [], productsOther: null, pollutionLevel: 'none', pollutionTypes: [], notes: null };

afterAll(async () => {
  await database.prisma.surfSession.deleteMany({ where: { spotId } });
  await database.prisma.spot.deleteMany({ where: { id: spotId } });
  await database.prisma.user.deleteMany({ where: { id: userId } });
  await database.disconnect();
});

it('paginates equal timestamps in descending UUID order and restricts reads and edits', async () => {
  await database.prisma.user.create({ data: { id: userId, email: 'session-fixture@example.test', displayName: 'Session Fixture', passwordHash: 'test' } });
  await database.prisma.spot.create({ data: { id: spotId, name: 'Session Fixture', city: 'Biarritz', countryCode: 'FR', adminAreaCode: '64',
    lat: 43, lng: -1, timezone: 'Europe/Paris', seabed: 'sand', breakType: 'beach', status: 'verified' } });
  const ids = [randomUUID(), randomUUID(), randomUUID()].sort().reverse();
  for (const id of ids) await repository.create(SurfSession.create(id, userId, content, null, now));
  const first = await repository.listOwned(userId, 2);
  expect(first.map(({ record }) => record.id)).toEqual(ids.slice(0, 2));
  const cursor = first[1]!.record;
  expect((await repository.listOwned(userId, 2, cursor)).map(({ record }) => record.id)).toEqual(ids.slice(2));
  expect(await repository.findOwned(other, cursor.id)).toBeNull();
  expect(await repository.listOwned(other, 2)).toEqual([]);
  const changed = first[1]!.update({ ...content, notes: 'Changed' }, now);
  expect(await repository.updateOwned(other, changed)).toBe(false);
  expect(await repository.updateOwned(userId, changed)).toBe(true);
  expect((await repository.findOwned(userId, cursor.id))?.record.notes).toBe('Changed');
});

it('summarizes totals, UTC months since the cut-off and the favourite spot for the owner only', async () => {
  const at = (iso: string, minutes: number, level: SessionContent['pollutionLevel'] = 'none') => SurfSession.create(randomUUID(), userId,
    { ...content, startedAt: new Date(iso), endedAt: new Date(new Date(iso).getTime() + minutes * 60_000), pollutionLevel: level,
      pollutionTypes: level === 'none' ? [] : ['debris'] }, null, new Date(new Date(iso).getTime() + 86_400_000));
  await repository.create(at('2025-01-10T08:00:00Z', 30));
  await repository.create(at('2026-11-30T23:30:00Z', 45, 'moderate'));
  await repository.create(at('2026-07-15T10:00:00Z', 20));
  const summary = await repository.summaryFor(userId, new Date('2026-01-01T00:00:00Z'));
  // 3 sessions from the first test (60 min each, December) + 3 here; only July is in the bathing season.
  expect(summary).toMatchObject({ sessions: 6, minutes: 3 * 60 + 30 + 45 + 20, spots: 1, pollutionReports: 1,
    offSeasonSessions: 5, offSeasonMinutes: 3 * 60 + 30 + 45, favoriteSpot: { id: spotId, name: 'Session Fixture', sessions: 6 } });
  expect(summary.firstSessionAt?.toISOString()).toBe('2025-01-10T08:00:00.000Z');
  expect(summary.byMonth).toEqual([{ month: '2026-07', sessions: 1, minutes: 20 }, { month: '2026-11', sessions: 1, minutes: 45 }, { month: '2026-12', sessions: 3, minutes: 180 }]);
  expect(await repository.summaryFor(other, new Date(0))).toEqual({ sessions: 0, minutes: 0, spots: 0, pollutionReports: 0, offSeasonSessions: 0, offSeasonMinutes: 0, firstSessionAt: null, byMonth: [], favoriteSpot: null });
});
