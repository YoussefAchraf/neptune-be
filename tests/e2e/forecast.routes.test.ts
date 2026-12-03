/**
 * TEST E2E  Forecast response, provider failures and spot visibility.
 */
import request from 'supertest';
import type { Spot } from '../../src/domain/entities/Spot';
import { buildTestApp } from '../helpers/buildTestApp';

const id = '00000000-0000-4000-8000-000000000001';
const endpoint = `/v1/spots/${  id  }/forecast`;
const spot: Spot = { id, name: 'Beach', city: 'Town', countryCode: 'FR', adminAreaCode: '64', lat: 43, lng: -1,
  timezone: 'Europe/Paris', seabed: 'sand', breakType: 'beach', status: 'verified', submittedBy: null,
  verifiedBy: null, createdAt: new Date(0), updatedAt: new Date(0) };

it('returns the public forecast and cache header', async () => {
  const { app, deps } = buildTestApp();
  jest.spyOn(deps.repositories.spotReads, 'findVerifiedById').mockResolvedValue(spot);
  const response = await request(app).get(endpoint).expect(200).expect('Cache-Control', 'public, max-age=600');
  expect(response.body).toMatchObject({ spotId: id, stale: false, source: 'open-meteo', hours: [], attribution: 'Weather data by Open-Meteo.com' });
});

it('returns stale data on provider failure, or 503 with Retry-After if no cache exists', async () => {
  const { app, deps } = buildTestApp();
  jest.spyOn(deps.repositories.spotReads, 'findVerifiedById').mockResolvedValue(spot);
  jest.spyOn(deps.forecastProvider, 'fetch').mockRejectedValue(new Error('Unavailable'));
  jest.spyOn(deps.repositories.spotForecasts, 'findBySpotId').mockResolvedValueOnce({ spotId: id, source: 'open-meteo', fetchedAt: new Date(0), hours: [] });
  expect((await request(app).get(endpoint).expect(200)).body).toMatchObject({ stale: true });
  const response = await request(app).get(endpoint).expect(503).expect('Retry-After', '60');
  expect(response.body).toMatchObject({ code: 'FORECAST_UNAVAILABLE' });
});

it('rejects unknown spots and malformed request parameters', async () => {
  const { app } = buildTestApp();
  await request(app).get(endpoint).expect(404);
  await request(app).get(endpoint).query({ unknown: 'true' }).expect(422);
  await request(app).get('/v1/spots/invalid/forecast').expect(422);
});
