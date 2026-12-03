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
