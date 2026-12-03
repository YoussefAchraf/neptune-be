/**
 * INTEGRATION  Forecast JSON cache round trip and cascading spot deletion.
 */
import type { ISpotForecast } from '../../src/domain/entities/SpotForecast';
import { createDatabase } from '../../src/infrastructure/database/prismaClient';
import { PgSpotForecastRepository } from '../../src/infrastructure/repositories/PgSpotForecastRepository';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL is required for integration tests');
const database = createDatabase(url);
const repository = new PgSpotForecastRepository(database.prisma);
const spotId = '00000000-0000-4000-8000-000000000005';
const forecast: ISpotForecast = {
  spotId, source: 'open-meteo', fetchedAt: new Date('2026-01-01T00:00:00Z'),
  hours: [{ time: '2026-01-01T00:00:00Z', waveHeightM: 1.1, wavePeriodS: null, waveDirectionDeg: null,
    swellHeightM: null, swellPeriodS: null, swellDirectionDeg: null, windSpeedKmh: 12, windGustsKmh: null,
    windDirectionDeg: null, seaLevelHeightM: null, seaSurfaceTemperatureC: null }],
};

afterAll(async () => {
  await database.prisma.spot.deleteMany({ where: { id: spotId } });
  await database.disconnect();
});

it('upserts normalized hours and removes the cache when the spot is deleted', async () => {
  await database.prisma.spot.deleteMany({ where: { id: spotId } });
  await database.prisma.spot.create({ data: {
    id: spotId, name: 'Forecast Test', city: 'Biarritz', countryCode: 'FR', adminAreaCode: '64',
    lat: 43, lng: -1, timezone: 'Europe/Paris', seabed: 'sand', breakType: 'beach', status: 'verified',
  } });
  expect(await repository.findBySpotId(spotId)).toBeNull();
  await repository.save(forecast);
  expect(await repository.findBySpotId(spotId)).toEqual(forecast);
  const updated = { ...forecast, fetchedAt: new Date('2026-01-01T04:00:00Z'), hours: [] };
  await repository.save(updated);
  expect(await repository.findBySpotId(spotId)).toEqual(updated);
  await database.prisma.spot.delete({ where: { id: spotId } });
  expect(await repository.findBySpotId(spotId)).toBeNull();
});
