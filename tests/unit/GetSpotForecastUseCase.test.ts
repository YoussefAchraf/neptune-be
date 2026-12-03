import type { Spot } from '../../src/domain/entities/Spot';
import type { ISpotForecast } from '../../src/domain/entities/SpotForecast';
import { GetSpotForecastUseCase } from '../../src/use-cases/spots/queries/GetSpotForecastUseCase';
import { FixedClock } from '../helpers/testDoubles';

it('fetches once before expiry, serves stale on outage, and fails without cache', async () => {
  const clock = new FixedClock();
  const spot: Spot = { id: 'spot', name: 'Beach', city: 'Town', countryCode: 'FR', adminAreaCode: '64',
    lat: 43, lng: -1, timezone: 'Europe/Paris', seabed: 'sand', breakType: 'beach', status: 'verified',
    submittedBy: null, verifiedBy: null, createdAt: clock.now(), updatedAt: clock.now() };
  let cached: ISpotForecast | null = null;
  const fetch = jest.fn().mockResolvedValueOnce([]).mockRejectedValue(new Error('Provider offline'));
  const useCase = new GetSpotForecastUseCase({ listVerified: async () => [], findVerifiedById: async () => spot }, {
    findBySpotId: async () => cached,
    save: async (forecast) => { cached = forecast; },
  }, { fetch }, clock);
  const fresh = await useCase.execute(spot.id);
  clock.advance(3 * 60 * 60 * 1000 - 1);
  expect(await useCase.execute(spot.id)).toEqual(fresh);
  expect(fetch).toHaveBeenCalledTimes(1);
  clock.advance(1);
  expect(await useCase.execute(spot.id)).toEqual({ ...fresh, stale: true });
  cached = null;
  await expect(useCase.execute(spot.id)).rejects.toMatchObject({ code: 'FORECAST_UNAVAILABLE', status: 503 });
});
