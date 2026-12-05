/**
 * INTEGRATION  Spot water-quality signal aggregates (task 021): recent window, rejected sessions left out,
 * unverified spots hidden from the map list, symptom counts per spot.
 */
import { randomUUID } from 'node:crypto';
import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import { PgSpotSignalRepository } from '../../src/infrastructure/repositories/PgSpotSignalRepository';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is required for integration tests');
const database = createDatabase(url);
const prisma = database.prisma;
const repository = new PgSpotSignalRepository(prisma);
const userId = randomUUID();
const verified: string = randomUUID();
const pending: string = randomUUID();
const now = new Date('2026-12-04T12:00:00Z');
const hoursAgo = (hours: number): Date => new Date(now.getTime() - hours * 3_600_000);

afterAll(async () => {
  await prisma.surfSession.deleteMany({ where: { spotId: { in: [verified, pending] } } });
  await prisma.spot.deleteMany({ where: { id: { in: [verified, pending] } } });
  await prisma.user.deleteMany({ where: { id: userId } });
  await database.disconnect();
});

async function session(spotId: string, startedAt: Date, level: 'none' | 'low' | 'high', types: ('debris' | 'chemical')[], reviewStatus = 'not_flagged', symptoms?: ('otitis' | 'none')[]): Promise<void> {
  const id = randomUUID();
  await prisma.surfSession.create({ data: { id, userId, spotId, startedAt, endedAt: new Date(startedAt.getTime() + 3_600_000), durationMinutes: 60,
    productsUsed: [], pollutionLevel: level, pollutionTypes: types, reviewStatus: reviewStatus as 'not_flagged' } });
  if (symptoms) await prisma.healthFollowUp.create({ data: { id: randomUUID(), surfSessionId: id, userId, symptoms, reportedAt: now } });
}

it('aggregates recent and 30-day pollution and symptoms, without rejected sessions or unverified spots', async () => {
  await prisma.user.create({ data: { id: userId, email: `signal-${userId}@example.test`, displayName: 'Signal Fixture', passwordHash: 'test' } });
  for (const [id, status] of [[verified, 'verified'], [pending, 'pending']] as const) {
    await prisma.spot.create({ data: { id, name: `Signal ${status}`, city: 'Anglet', countryCode: 'FR', adminAreaCode: '64', lat: 43.5, lng: -1.5,
      timezone: 'Europe/Paris', seabed: 'sand', breakType: 'beach', status } });
  }
  await session(verified, hoursAgo(5), 'high', ['debris', 'chemical'], 'unreviewed', ['otitis']);
  await session(verified, hoursAgo(30), 'low', ['debris'], 'validated', ['none']);
  await session(verified, hoursAgo(100), 'low', ['debris']);
  await session(verified, hoursAgo(10), 'high', ['chemical'], 'rejected', ['otitis']);
  await session(verified, hoursAgo(20), 'none', [], 'not_flagged', ['none']);
  await session(verified, hoursAgo(24 * 40), 'high', ['debris']);
  await session(pending, hoursAgo(2), 'high', ['debris']);

  const recent = (await repository.recent(hoursAgo(72), 500)).filter((row) => [verified, pending].includes(row.spotId));
  expect(recent).toEqual([{ spotId: verified, reports: 2, latestAt: hoursAgo(5) }]);

  const counts = await repository.forSpot(verified, hoursAgo(72), hoursAgo(24 * 30));
  expect(counts).toEqual({ recentReports: 2, latestReportAt: hoursAgo(5), sessions: 4, pollutionReports: 3, debris: 3, chemical: 1, bacteriological: 0,
    health: { reports: 3, otitis: 1, gastroenteritis: 0, skinIrritation: 0, none: 2 } });
});

it('adds anonymous community reports to the pollution counts, never to sessions or symptoms, and purges old ones (task 028)', async () => {
  const report = async (spotId: string, createdAt: Date, types: ('debris' | 'chemical' | 'bacteriological')[]): Promise<void> => {
    await repository.addCommunityReport({ id: randomUUID(), spotId, types, source: 'terminal', createdAt });
  };
  await report(verified, hoursAgo(1), ['bacteriological', 'debris']);
  await report(verified, hoursAgo(24 * 10), ['chemical']);
  await report(verified, hoursAgo(24 * 100), ['debris']);
  await report(pending, hoursAgo(1), ['debris']);

  const recent = (await repository.recent(hoursAgo(72), 500)).filter((row) => [verified, pending].includes(row.spotId));
  expect(recent).toEqual([{ spotId: verified, reports: 3, latestAt: hoursAgo(1) }]);

  const counts = await repository.forSpot(verified, hoursAgo(72), hoursAgo(24 * 30));
  expect(counts).toEqual({ recentReports: 3, latestReportAt: hoursAgo(1), sessions: 4, pollutionReports: 5, debris: 4, chemical: 2, bacteriological: 1,
    health: { reports: 3, otitis: 1, gastroenteritis: 0, skinIrritation: 0, none: 2 } });

  expect(await repository.purgeCommunityReports(hoursAgo(24 * 90))).toBeGreaterThanOrEqual(1);
  expect(await prisma.communityReport.count({ where: { spotId: { in: [verified, pending] } } })).toBe(3);
});
