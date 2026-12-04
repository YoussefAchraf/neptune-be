/**
 * TEST E2E  Organization analytics and exports over HTTP (task 011): every route requires membership (the same
 * 404 for another organization or an unknown slug), regions reach the repository (ngo_free = all), health
 * months below 5 reports are suppressed, the 2-year range limit, and the CSV / GeoJSON exports (anonymized,
 * audited with the organization id). No response carries user ids, emails or names.
 */
import request from 'supertest';
import { User } from '../../src/domain/entities/User';
import type { ExportRow } from '../../src/domain/interfaces/IExportRepository';
import { buildTestApp } from '../helpers/buildTestApp';

const ALICE = '00000000-0000-4000-8000-0000000000a1';
const BOB = '00000000-0000-4000-8000-0000000000b1';
const range = { from: '2026-01-01', to: '2026-07-01' };
const SECTIONS = ['summary', 'spots', 'exposure-by-month', 'products', 'pollution', 'health'];

async function fixture() {
  const testApp = buildTestApp();
  const { deps, store, clock, organizations } = testApp;
  for (const [id, email] of [[ALICE, 'alice@example.com'], [BOB, 'bob@example.com']] as const) {
    const user = User.create({ id, email, passwordHash: 'x', displayName: email, now: clock.now() });
    await store.save(user);
  }
  const at = clock.now();
  await organizations.create({ id: '00000000-0000-4000-8000-00000000a001', name: 'Surfrider', slug: 'surfrider', plan: 'ngo_free', subscriptionStatus: 'none', createdAt: at }, []);
  await organizations.create({ id: '00000000-0000-4000-8000-00000000b001', name: 'Basque Lab', slug: 'basque-lab', plan: 'pro', subscriptionStatus: 'active', createdAt: at },
    [{ countryCode: 'FR', adminAreaCode: '64' }]);
  organizations.addMember('00000000-0000-4000-8000-00000000a001', ALICE, 'analyst');
  organizations.addMember('00000000-0000-4000-8000-00000000b001', BOB, 'admin');
  const cookie = (userId: string) => [`accessToken=${deps.accessTokens.sign({ userId, platformRole: 'waterman' })}`];
  return { ...testApp, http: request(testApp.app), alice: cookie(ALICE), bob: cookie(BOB) };
}

it('answers the same 404 to non-members and unknown slugs on every analytics and export route', async () => {
  const { http, bob } = await fixture();
  const paths = [...SECTIONS.map((section) => `analytics/${section}`), 'exports/surf-sessions.csv', 'exports/surf-sessions.geojson'];
  for (const path of paths) {
    const cross = await http.get(`/v1/orgs/surfrider/${path}`).query(range).set('Cookie', bob);
    const unknown = await http.get(`/v1/orgs/nobody/${path}`).query(range).set('Cookie', bob);
    expect([path, cross.status]).toEqual([path, 404]);
    expect(unknown.body).toEqual(cross.body);
  }
  await http.get('/v1/orgs/surfrider/analytics/summary').query(range).expect(401);
});

it('passes the organization regions (ngo_free: all) and validates the range', async () => {
  const { http, alice, bob, deps } = await fixture();
  const summary = jest.spyOn(deps.repositories.analytics, 'summary');
  await http.get('/v1/orgs/surfrider/analytics/summary').query(range).set('Cookie', alice).expect(200);
  expect(summary).toHaveBeenLastCalledWith({ from: new Date(range.from), to: new Date(range.to), spotId: null, regions: null });
  const spotId = '00000000-0000-4000-8000-00000000c001';
  await http.get('/v1/orgs/basque-lab/analytics/summary').query({ ...range, spotId }).set('Cookie', bob).expect(200);
  expect(summary).toHaveBeenLastCalledWith({ from: new Date(range.from), to: new Date(range.to), spotId, regions: [{ countryCode: 'FR', adminAreaCode: '64' }] });

  await http.get('/v1/orgs/surfrider/analytics/summary').query({ from: '2024-01-01', to: '2026-07-01' }).set('Cookie', alice).expect(422);
  await http.get('/v1/orgs/surfrider/analytics/summary').query({ from: '2026-07-01', to: '2026-01-01' }).set('Cookie', alice).expect(422);
  await http.get('/v1/orgs/surfrider/analytics/summary').query({ ...range, extra: 1 }).set('Cookie', alice).expect(422);
});

it('suppresses health months under 5 reports and keeps them out of the totals', async () => {
  const { http, alice, deps } = await fixture();
  jest.spyOn(deps.repositories.analytics, 'healthByMonth').mockResolvedValue([
    { month: '2026-01', reports: 4, otitis: 4, gastroenteritis: 0, skinIrritation: 0, none: 0 },
    { month: '2026-02', reports: 6, otitis: 1, gastroenteritis: 2, skinIrritation: 0, none: 3 },
  ]);
  const health = await http.get('/v1/orgs/surfrider/analytics/health').query(range).set('Cookie', alice).expect(200);
  expect(health.body).toEqual({
    minGroupSize: 5,
    totals: { reports: 6, otitis: 1, gastroenteritis: 2, skinIrritation: 0, none: 3 },
    buckets: [{ month: '2026-01', suppressed: true }, { month: '2026-02', reports: 6, otitis: 1, gastroenteritis: 2, skinIrritation: 0, none: 3 }],
  });
  expect(JSON.stringify(health.body)).not.toContain('"otitis":4');
});

it('exports CSV and GeoJSON without identifiers, audited with the organization', async () => {
  const { http, bob, deps } = await fixture();
  const row: ExportRow = { id: 'private-session', userId: 'private-user', startedAt: new Date('2026-02-01T09:41Z'), endedAt: new Date('2026-02-01T10:41Z'),
    durationMinutes: 60, swimmersCount: 3, watermenCount: 5, fishingBoatsCount: 0, leisureBoatsCount: 1, sailingBoatsCount: null,
    productsUsed: ['sunscreen'], pollutionLevel: 'moderate', pollutionTypes: ['debris'], reviewStatus: 'unreviewed',
    spot: { name: 'Côte des Basques', city: 'Biarritz', countryCode: 'FR', adminAreaCode: '64', lat: 43.47, lng: -1.57 } };
  const batch = jest.spyOn(deps.repositories.exports, 'batch');
  const audit = jest.spyOn(deps.repositories.exports, 'audit');
  batch.mockResolvedValueOnce([row]).mockResolvedValueOnce([]);
  const csv = await http.get('/v1/orgs/basque-lab/exports/surf-sessions.csv').query(range).set('Cookie', bob).expect(200);
  expect(csv.headers['content-disposition']).toContain('basque-lab-surf-sessions.csv');
  expect(csv.text).toContain('"Côte des Basques","Biarritz","FR","64",43.47,-1.57,"2026-02-01T09:00:00.000Z"');

  batch.mockResolvedValueOnce([row, { ...row, id: 'second' }]).mockResolvedValueOnce([]);
  const geo = await http.get('/v1/orgs/basque-lab/exports/surf-sessions.geojson').query(range).set('Cookie', bob).expect(200);
  expect(geo.headers['content-type']).toContain('application/geo+json');
  const collection = JSON.parse(geo.text) as { type: string; features: { geometry: { coordinates: number[] }; properties: Record<string, unknown> }[] };
  expect(collection.type).toBe('FeatureCollection');
  expect(collection.features).toHaveLength(2);
  expect(collection.features[0]?.geometry.coordinates).toEqual([-1.57, 43.47]);
  expect(collection.features[0]?.properties).toMatchObject({ spotName: 'Côte des Basques', pollutionLevel: 'moderate', productsUsed: 'sunscreen' });
  expect(collection.features[0]?.properties['pseudonym']).toEqual(collection.features[1]?.properties['pseudonym']);
  for (const text of [csv.text, geo.text]) expect(text).not.toMatch(/private-user|private-session|bob@example/);

  expect(batch.mock.calls[0]?.[0]).toEqual({ from: new Date(range.from), to: new Date(range.to), spotId: null, regions: [{ countryCode: 'FR', adminAreaCode: '64' }] });
  expect(audit).toHaveBeenCalledWith(expect.objectContaining({ userId: BOB, organizationId: '00000000-0000-4000-8000-00000000b001', format: 'geojson', rowCount: 2 }));
});

describe('advocacy report (task 023)', () => {
  it('splits the year by bathing season, suppresses small health halves and keeps the same 404 / 422 rules', async () => {
    const { http, alice, bob, deps } = await fixture();
    const analytics = deps.repositories.analytics;
    jest.spyOn(analytics, 'seasonMonths').mockResolvedValue([
      { month: '2025-01', sessions: 4, exposureMinutes: 240, pollutionReports: 2, debris: 1, chemical: 1, bacteriological: 0 },
      { month: '2025-07', sessions: 6, exposureMinutes: 360, pollutionReports: 1, debris: 1, chemical: 0, bacteriological: 0 },
      { month: '2025-11', sessions: 2, exposureMinutes: 120, pollutionReports: 1, debris: 0, chemical: 0, bacteriological: 1 },
    ]);
    jest.spyOn(analytics, 'contributorsBySeason').mockResolvedValue({ inSeason: 3, offSeason: 2 });
    const spots = jest.spyOn(analytics, 'topOffSeasonSpots').mockResolvedValue([{ name: 'Mundaka', city: 'Mundaka', countryCode: 'ES', sessions: 4, exposureMinutes: 240, pollutionReports: 2 }]);
    jest.spyOn(analytics, 'healthByMonth').mockResolvedValue([
      { month: '2025-01', reports: 6, otitis: 2, gastroenteritis: 1, skinIrritation: 0, none: 3 },
      { month: '2025-02', reports: 3, otitis: 3, gastroenteritis: 0, skinIrritation: 0, none: 0 },
      { month: '2025-08', reports: 4, otitis: 1, gastroenteritis: 0, skinIrritation: 0, none: 3 },
    ]);
    const response = await http.get('/v1/orgs/surfrider/analytics/advocacy').query({ year: 2025 }).set('Cookie', alice).expect(200);
    const report = response.body.report;
    expect(report).toMatchObject({
      year: 2025, organization: { name: 'Surfrider', slug: 'surfrider' }, regions: null, bathingSeason: { firstMonth: 6, lastMonth: 9 }, minGroupSize: 5,
      inSeason: { sessions: 6, exposureMinutes: 360, contributors: 3, pollutionReports: 1, types: { debris: 1, chemical: 0, bacteriological: 0 } },
      offSeason: { sessions: 6, exposureMinutes: 360, contributors: 2, pollutionReports: 3, types: { debris: 1, chemical: 1, bacteriological: 1 } },
      offSeasonShare: { sessions: 0.5, exposure: 0.5, pollutionReports: 0.75 },
      topOffSeasonSpots: [{ name: 'Mundaka', sessions: 4 }],
      health: { inSeason: { suppressed: true }, offSeason: { suppressed: false, reports: 6, otitis: 2, gastroenteritis: 1, skinIrritation: 0, none: 3 } },
    });
    expect(report.months).toHaveLength(12);
    expect(report.months[6]).toEqual({ month: '2025-07', inSeason: true, sessions: 6, exposureMinutes: 360, pollutionReports: 1 });
    expect(report.months[1]).toEqual({ month: '2025-02', inSeason: false, sessions: 0, exposureMinutes: 0, pollutionReports: 0 });
    expect(JSON.stringify(report)).not.toMatch(/"otitis":3|"reports":4/);
    expect(spots).toHaveBeenCalledWith({ from: new Date('2025-01-01T00:00:00Z'), to: new Date('2026-01-01T00:00:00Z'), spotId: null, regions: null }, 5);

    await http.get('/v1/orgs/basque-lab/analytics/advocacy').query({ year: 2025 }).set('Cookie', bob).expect(200);
    expect(spots).toHaveBeenLastCalledWith(expect.objectContaining({ regions: [{ countryCode: 'FR', adminAreaCode: '64' }] }), 5);
    await http.get('/v1/orgs/surfrider/analytics/advocacy').query({ year: 2025 }).set('Cookie', bob).expect(404);
    await http.get('/v1/orgs/surfrider/analytics/advocacy').query({ year: 2099 }).set('Cookie', alice).expect(422);
    await http.get('/v1/orgs/surfrider/analytics/advocacy').query({ year: 2019 }).set('Cookie', alice).expect(422);
    await http.get('/v1/orgs/surfrider/analytics/advocacy').set('Cookie', alice).expect(422);
    await http.get('/v1/orgs/surfrider/analytics/advocacy').query({ year: 2025 }).expect(401);
  });
});
