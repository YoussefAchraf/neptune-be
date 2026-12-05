/**
 * INTEGRATION  Organization analytics SQL against Postgres (task 011): region filter (area, whole country, none,
 * all), spot filter, month buckets, product / pollution unnesting, health counts by symptom; and the export
 * batch with the same region rule plus an organization audit written inside the tenant (RLS).
 * Fixture times sit in 1999 so other rows of the dev database (including the load seed) never match.
 */
import { randomUUID } from 'node:crypto';
import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import { PgAnalyticsRepository } from '../../src/infrastructure/repositories/PgAnalyticsRepository';
import { PgExportRepository } from '../../src/infrastructure/repositories/PgExportRepository';
import { PgOrganizationRepository } from '../../src/infrastructure/repositories/PgOrganizationRepository';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is required for integration tests');
const database = createDatabase(url);
const prisma = database.prisma;
const analytics = new PgAnalyticsRepository(prisma);
const exportRepository = new PgExportRepository(prisma);
const organizations = new PgOrganizationRepository(prisma);
const [biarritz, hossegor, mundaka] = [randomUUID(), randomUUID(), randomUUID()];
const [surfer, other] = [randomUUID(), randomUUID()];
const orgId = randomUUID();
const from = new Date('1999-01-01T00:00:00Z');
const to = new Date('1999-04-01T00:00:00Z');
const all = { from, to, spotId: null, regions: null };

beforeAll(async () => {
  await prisma.user.createMany({ data: [surfer, other].map((id) => ({ id, email: `an-${id}@example.test`, displayName: 'An', passwordHash: 'x' })) });
  const spot = (id: string, name: string, countryCode: string, adminAreaCode: string) => ({ id, name: `${name} ${id.slice(0, 6)}`, city: name, countryCode, adminAreaCode,
    lat: 43.4, lng: -1.5, timezone: 'Europe/Paris', seabed: 'sand' as const, breakType: 'beach' as const, status: 'verified' as const });
  await prisma.spot.createMany({ data: [spot(biarritz, 'Biarritz', 'FR', '64'), spot(hossegor, 'Hossegor', 'FR', '40'), spot(mundaka, 'Mundaka', 'ES', 'BI')] });
  const session = (spotId: string, userId: string, startedAt: string, extra: object = {}) => ({ id: randomUUID(), spotId, userId, startedAt: new Date(startedAt),
    endedAt: new Date(startedAt), durationMinutes: 60, productsUsed: [], pollutionLevel: 'none' as const, pollutionTypes: [], reviewStatus: 'not_flagged' as const, ...extra });
  const rows = [
    session(biarritz, surfer, '1999-01-10T08:00:00Z', { productsUsed: ['sunscreen', 'fuel'], pollutionLevel: 'high', pollutionTypes: ['chemical'], swimmersCount: 4 }),
    session(biarritz, other, '1999-01-20T08:00:00Z', { productsUsed: ['sunscreen'], swimmersCount: 2 }),
    session(hossegor, surfer, '1999-02-05T08:00:00Z', { durationMinutes: 90, pollutionLevel: 'low', pollutionTypes: ['debris'] }),
    session(mundaka, other, '1999-03-15T08:00:00Z'),
    session(mundaka, other, '1998-12-31T23:59:00Z'),
  ];
  await prisma.surfSession.createMany({ data: rows });
  await prisma.healthFollowUp.createMany({ data: [
    { id: randomUUID(), surfSessionId: rows[0]?.id ?? '', userId: surfer, symptoms: ['otitis', 'skin_irritation'], reportedAt: new Date('1999-01-11T08:00:00Z') },
    { id: randomUUID(), surfSessionId: rows[1]?.id ?? '', userId: other, symptoms: ['none'], reportedAt: new Date('1999-01-21T08:00:00Z') },
  ] });
  await organizations.create({ id: orgId, name: 'Analytics IT', slug: `an-${orgId.slice(0, 8)}`, plan: 'pro', subscriptionStatus: 'none', createdAt: from }, []);
});

afterAll(async () => {
  await prisma.surfSession.deleteMany({ where: { spotId: { in: [biarritz, hossegor, mundaka] } } });
  await prisma.spot.deleteMany({ where: { id: { in: [biarritz, hossegor, mundaka] } } });
  await prisma.exportAudit.deleteMany({ where: { userId: surfer } });
  await prisma.organization.deleteMany({ where: { id: orgId } });
  await prisma.user.deleteMany({ where: { id: { in: [surfer, other] } } });
  await database.disconnect();
});

it('aggregates sessions, exposure, spots and contributors inside the range', async () => {
  expect(await analytics.summary(all)).toMatchObject({ sessions: 4, exposureMinutes: 270, activeSpots: 3, contributors: 2, averages: { swimmers: 3 } });
  expect(await analytics.exposureByMonth(all)).toEqual([
    { month: '1999-01', sessions: 2, exposureMinutes: 120 },
    { month: '1999-02', sessions: 1, exposureMinutes: 90 },
    { month: '1999-03', sessions: 1, exposureMinutes: 60 },
  ]);
  const spots = await analytics.spots(all, 10);
  expect(spots[0]).toMatchObject({ spotId: biarritz, sessions: 2, pollutedSessions: 1, countryCode: 'FR', adminAreaCode: '64' });
});

it('applies regions: one area, a whole country, none at all, and a spot filter', async () => {
  expect((await analytics.summary({ ...all, regions: [{ countryCode: 'FR', adminAreaCode: '64' }] })).sessions).toBe(2);
  expect((await analytics.summary({ ...all, regions: [{ countryCode: 'FR', adminAreaCode: '*' }] })).sessions).toBe(3);
  expect((await analytics.summary({ ...all, regions: [{ countryCode: 'ES', adminAreaCode: 'BI' }, { countryCode: 'FR', adminAreaCode: '40' }] })).sessions).toBe(2);
  expect((await analytics.summary({ ...all, regions: [] })).sessions).toBe(0);
  expect((await analytics.summary({ ...all, spotId: hossegor })).exposureMinutes).toBe(90);
});

it('counts products, pollution levels and types, and health symptoms', async () => {
  expect(await analytics.products(all)).toEqual([{ key: 'sunscreen', sessions: 2 }, { key: 'fuel', sessions: 1 }]);
  const pollution = await analytics.pollution(all);
  expect(pollution.levels).toEqual([{ key: 'high', sessions: 1 }, { key: 'low', sessions: 1 }, { key: 'none', sessions: 2 }]);
  expect(pollution.types).toEqual([{ key: 'chemical', sessions: 1 }, { key: 'debris', sessions: 1 }]);
  expect(await analytics.healthByMonth(all)).toEqual([{ month: '1999-01', reports: 2, otitis: 1, gastroenteritis: 0, skinIrritation: 1, none: 1 }]);
});

it('exports only the visible sessions and audits inside the tenant', async () => {
  const rows = await exportRepository.batch({ ...all, regions: [{ countryCode: 'FR', adminAreaCode: '*' }] });
  expect(rows.map((row) => row.spot.city).sort()).toEqual(['Biarritz', 'Biarritz', 'Hossegor']);
  await exportRepository.audit({ userId: surfer, organizationId: orgId, format: 'geojson', filter: { ...all, spotId: hossegor }, rowCount: 3 });
  const saved = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.bypass_rls', 'on', true)`;
    return tx.exportAudit.findFirst({ where: { userId: surfer } });
  });
  expect(saved).toMatchObject({ organizationId: orgId, format: 'geojson', rowCount: 3, filters: { from: from.toISOString(), to: to.toISOString(), spotId: hossegor } });
});

it('splits a year by bathing season for the advocacy report (task 023), rejected reports excluded', async () => {
  const at = (startedAt: string, userId: string, minutes: number, extra: object = {}) => ({ id: randomUUID(), spotId: biarritz, userId, startedAt: new Date(startedAt),
    endedAt: new Date(startedAt), durationMinutes: minutes, productsUsed: [], pollutionLevel: 'none' as const, pollutionTypes: [], reviewStatus: 'not_flagged' as const, ...extra });
  await prisma.surfSession.createMany({ data: [
    at('1997-01-15T08:00:00Z', surfer, 60, { pollutionLevel: 'high', pollutionTypes: ['debris'] }),
    at('1997-07-10T08:00:00Z', other, 30, { pollutionLevel: 'low', pollutionTypes: ['chemical'], reviewStatus: 'rejected' }),
    at('1997-08-01T08:00:00Z', surfer, 45),
    at('1997-11-02T08:00:00Z', other, 90, { pollutionLevel: 'high', pollutionTypes: ['bacteriological'] }),
  ] });
  const year = { from: new Date('1997-01-01T00:00:00Z'), to: new Date('1998-01-01T00:00:00Z'), spotId: biarritz, regions: null };
  expect(await analytics.seasonMonths(year)).toEqual([
    { month: '1997-01', sessions: 1, exposureMinutes: 60, pollutionReports: 1, debris: 1, chemical: 0, bacteriological: 0 },
    { month: '1997-07', sessions: 1, exposureMinutes: 30, pollutionReports: 0, debris: 0, chemical: 0, bacteriological: 0 },
    { month: '1997-08', sessions: 1, exposureMinutes: 45, pollutionReports: 0, debris: 0, chemical: 0, bacteriological: 0 },
    { month: '1997-11', sessions: 1, exposureMinutes: 90, pollutionReports: 1, debris: 0, chemical: 0, bacteriological: 1 },
  ]);
  expect(await analytics.contributorsBySeason(year)).toEqual({ inSeason: 2, offSeason: 2 });
  expect(await analytics.topOffSeasonSpots(year, 5)).toEqual([{ name: expect.stringContaining('Biarritz'), city: 'Biarritz', countryCode: 'FR', sessions: 2, exposureMinutes: 150, pollutionReports: 2 }]);
  expect(await analytics.topOffSeasonSpots({ ...year, regions: [{ countryCode: 'ES', adminAreaCode: '*' }] }, 5)).toEqual([]);
});
