/**
 * INTEGRATION  Photo storage against Postgres (task 015, ADR 0010): bytes round-trip through bytea, lists carry
 * no bytes, the per-session limit and the budget are enforced in the insert transaction, a not-flagged session
 * enters the moderation queue, the moderator view lists the photo ids, the GDPR export lists the metadata and
 * the purge deletes the photos while the anonymized session stays.
 */
import { randomUUID } from 'node:crypto';
import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import { PgAccountDataRepository } from '../../src/infrastructure/repositories/PgAccountDataRepository';
import { PgModerationRepository } from '../../src/infrastructure/repositories/PgModerationRepository';
import { PgPhotoRepository } from '../../src/infrastructure/repositories/PgPhotoRepository';
import { jpegWithGps } from '../fixtures/images';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is required for integration tests');
const database = createDatabase(url);
const prisma = database.prisma;
const store = new PgPhotoRepository(prisma);
const userId = randomUUID();
const spotId = randomUUID();
const sessionId = randomUUID();
const at = new Date('2026-06-01T10:00:00Z');
const meta = (bytes: number) => ({ id: randomUUID(), surfSessionId: sessionId, mimeType: 'image/jpeg' as const, width: 1280, height: 960, bytes, sha256: 'a'.repeat(64), createdAt: at });

beforeAll(async () => {
  await prisma.user.create({ data: { id: userId, email: `photo-${userId}@example.test`, displayName: 'Photo', passwordHash: 'x', deletionRequestedAt: at } });
  await prisma.spot.create({ data: { id: spotId, name: 'Photo Spot', city: 'Testville', countryCode: 'XP', adminAreaCode: '1', lat: 1, lng: 1, timezone: 'UTC', seabed: 'sand', breakType: 'beach', status: 'verified' } });
  await prisma.surfSession.create({ data: { id: sessionId, userId, spotId, startedAt: at, endedAt: at, durationMinutes: 30, productsUsed: [], pollutionLevel: 'low',
    pollutionTypes: ['debris'], reviewStatus: 'not_flagged' } });
});

afterAll(async () => {
  await prisma.surfSession.deleteMany({ where: { id: sessionId } });
  await prisma.spot.deleteMany({ where: { id: spotId } });
  await prisma.user.deleteMany({ where: { id: userId } });
  await database.disconnect();
});

it('stores, lists without bytes, limits, budgets, flags, exports and purges', async () => {
  const data = jpegWithGps();
  const first = meta(data.length);
  const budget = (await store.usedBytes()) + 10_000;
  expect(await store.save({ ...first, data }, { perSession: 2, budgetBytes: budget })).toBe('saved');
  expect((await prisma.surfSession.findUnique({ where: { id: sessionId }, select: { reviewStatus: true } }))?.reviewStatus).toBe('unreviewed');
  expect(Buffer.compare((await store.readData(first.id)) ?? Buffer.alloc(0), data)).toBe(0);
  expect(await store.listForSession(sessionId)).toEqual([first]);
  expect(await store.findAccess(first.id)).toEqual({ photo: first, ownerId: userId, spot: { countryCode: 'XP', adminAreaCode: '1' } });
  expect(await store.save({ ...meta(20_000), data }, { perSession: 2, budgetBytes: budget })).toBe('storage_full');
  expect(await store.save({ ...meta(10), data }, { perSession: 2, budgetBytes: budget })).toBe('saved');
  expect(await store.save({ ...meta(10), data }, { perSession: 2, budgetBytes: budget })).toBe('session_full');
  expect(await store.countForSession(sessionId)).toBe(2);

  const reviewed = await new PgModerationRepository(prisma).findSession(sessionId, null);
  // Both photos share created_at here: the repository breaks the tie by id, so only membership is stable.
  expect(reviewed?.photoIds).toHaveLength(2);
  expect(reviewed?.photoIds).toContain(first.id);
  const accountData = new PgAccountDataRepository(prisma);
  const exported = await accountData.exportFor(userId);
  expect(exported.surfSessions[0]?.photos).toHaveLength(2);
  expect(JSON.stringify(exported)).not.toContain('"data"');

  expect(await accountData.purge(userId, at)).toBe('purged');
  expect(await store.countForSession(sessionId)).toBe(0);
  expect(await prisma.surfSession.findUnique({ where: { id: sessionId }, select: { userId: true } })).toEqual({ userId: null });
});
