/**
 * TEST E2E  Public spot catalog HTTP contract.
 */
import request from 'supertest';
import type { Spot } from '../../src/domain/entities/Spot';
import { buildTestApp } from '../helpers/buildTestApp';

const id = '00000000-0000-4000-8000-000000000001';
const spot: Spot = {
  id, name: 'Grande Plage', city: 'Biarritz', countryCode: 'FR', adminAreaCode: '64', lat: 43.5123456, lng: -1.5,
  timezone: 'Europe/Paris', seabed: 'sand', breakType: 'beach', status: 'verified', submittedBy: null, verifiedBy: null,
  createdAt: new Date(0), updatedAt: new Date(0),
};

it('passes WGS84 bbox or q to the catalog and returns bounded public summaries', async () => {
  const { app, deps } = buildTestApp();
  const list = jest.spyOn(deps.repositories.spotReads, 'listVerified').mockResolvedValue([spot, spot]);
  const response = await request(app).get('/v1/spots').query({ bbox: '-2,43,-1,44', limit: 1 }).expect(200);
  expect(response.headers['cache-control']).toBe('public, max-age=300');
  expect(response.body).toEqual({ items: [{ id, name: spot.name, city: spot.city, countryCode: 'FR', lat: 43.51235, lng: -1.5 }], truncated: true });
  expect(list).toHaveBeenLastCalledWith({ bounds: { minLng: -2, minLat: 43, maxLng: -1, maxLat: 44 } }, 2);
  await request(app).get('/v1/spots').query({ q: ' Grande ' }).expect(200);
  expect(list).toHaveBeenLastCalledWith({ query: 'Grande' }, 301);
});

it.each([{}, { bbox: '9,20,8,30' }, { bbox: '-181,1,1,2' }, { bbox: '-2,43,-1,44', q: 'beach' }, { q: 'beach', limit: 501 }])('rejects invalid list filters %j', async (query) => {
  const response = await request(buildTestApp().app).get('/v1/spots').query(query).expect(422);
  expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
});

it('returns public detail or 404 and rejects malformed IDs', async () => {
  const { app, deps } = buildTestApp();
  const find = jest.spyOn(deps.repositories.spotReads, 'findVerifiedById').mockResolvedValueOnce(spot);
  const response = await request(app).get(`/v1/spots/${  id}`).expect(200);
  expect(response.body.spot).toEqual({ id, name: spot.name, city: spot.city, countryCode: 'FR', lat: 43.51235, lng: -1.5, timezone: 'Europe/Paris', seabed: 'sand', breakType: 'beach' });
  const missing = await request(app).get(`/v1/spots/${  id}`).expect(404);
  expect(missing.body).toMatchObject({ code: 'NOT_FOUND' });
  await request(app).get('/v1/spots/bad-id').expect(422);
  expect(find).toHaveBeenCalledTimes(2);
});

describe('water-quality signal (task 021)', () => {
  const counts = { recentReports: 2, latestReportAt: new Date('2025-12-31T09:00:00Z'), sessions: 12, pollutionReports: 4, debris: 3, chemical: 1, bacteriological: 0,
    health: { reports: 4, otitis: 2, gastroenteritis: 1, skinIrritation: 0, none: 1 } };

  it('lists spots with recent reports for the map, windowed on the last 72 hours', async () => {
    const { app, deps, clock } = buildTestApp();
    const recent = jest.spyOn(deps.repositories.spotSignals, 'recent').mockResolvedValue([{ spotId: id, reports: 2, latestAt: new Date('2025-12-31T09:00:00Z') }]);
    const response = await request(app).get('/v1/spots/signals').expect(200);
    expect(response.body).toEqual({ recentHours: 72, items: [{ spotId: id, reports: 2, latestAt: '2025-12-31T09:00:00.000Z' }] });
    expect(recent).toHaveBeenCalledWith(new Date(clock.now().getTime() - 72 * 3_600_000), 500);
    await request(app).get('/v1/spots/signals').query({ extra: 1 }).expect(422);
  });

  it('suppresses symptom counts under 5 reports and returns them from 5 on', async () => {
    const { app, deps, clock } = buildTestApp();
    jest.spyOn(deps.repositories.spotReads, 'findVerifiedById').mockResolvedValue(spot);
    const forSpot = jest.spyOn(deps.repositories.spotSignals, 'forSpot').mockResolvedValue(counts);
    const small = await request(app).get(`/v1/spots/${id}/signal`).expect(200);
    expect(small.body.signal).toEqual({ spotId: id, recentHours: 72, trendDays: 30, recentReports: 2, latestReportAt: '2025-12-31T09:00:00.000Z', sessions: 12,
      pollutionReports: 4, types: { debris: 3, chemical: 1, bacteriological: 0 }, health: { minGroupSize: 5, suppressed: true } });
    expect(JSON.stringify(small.body)).not.toContain('otitis');
    const now = clock.now().getTime();
    expect(forSpot).toHaveBeenCalledWith(id, new Date(now - 72 * 3_600_000), new Date(now - 30 * 86_400_000));

    forSpot.mockResolvedValue({ ...counts, health: { reports: 5, otitis: 2, gastroenteritis: 1, skinIrritation: 0, none: 2 } });
    const large = await request(app).get(`/v1/spots/${id}/signal`).expect(200);
    expect(large.body.signal.health).toEqual({ minGroupSize: 5, suppressed: false, reports: 5, otitis: 2, gastroenteritis: 1, skinIrritation: 0, none: 2 });
  });

  it('hides health while the feature is off and answers 404 for an unknown spot', async () => {
    const off = buildTestApp({ healthEnabled: false });
    jest.spyOn(off.deps.repositories.spotReads, 'findVerifiedById').mockResolvedValue(spot);
    jest.spyOn(off.deps.repositories.spotSignals, 'forSpot').mockResolvedValue(counts);
    expect((await request(off.app).get(`/v1/spots/${id}/signal`).expect(200)).body.signal.health).toBeNull();
    await request(buildTestApp().app).get(`/v1/spots/${id}/signal`).expect(404);
  });
});
