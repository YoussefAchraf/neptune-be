/**
 * LAYER    use-cases/spots/queries
 * ROLE     Reads the forecast cache and refreshes it on demand.
 */
import type { ForecastHour, ISpotForecast } from '../../../domain/entities/SpotForecast';
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IForecastProvider } from '../../../domain/interfaces/IForecastProvider';
import type { ISpotForecastRepository } from '../../../domain/interfaces/ISpotForecastRepository';
import type { ISpotReadRepository } from '../../../domain/interfaces/ISpotReadRepository';

const CACHE_TTL_MS = 3 * 60 * 60 * 1000;

export class GetSpotForecastUseCase {
  constructor(private readonly spots: ISpotReadRepository, private readonly cache: ISpotForecastRepository,
    private readonly provider: IForecastProvider, private readonly clock: IClock) {}

  async execute(spotId: string): Promise<{ forecast: ISpotForecast; stale: boolean }> {
    const spot = await this.spots.findVerifiedById(spotId);
    if (!spot) throw AppError.notFound('Spot');
    const cached = await this.cache.findBySpotId(spotId);
    if (cached && this.clock.now().getTime() - cached.fetchedAt.getTime() < CACHE_TTL_MS) {
      return { forecast: cached, stale: false };
    }
    let hours: ForecastHour[];
    try {
      hours = await this.provider.fetch(spot.lat, spot.lng, spot.timezone);
    } catch {
      if (cached) return { forecast: cached, stale: true };
      throw new AppError('FORECAST_UNAVAILABLE', 'Forecast unavailable', 503);
    }
    const forecast: ISpotForecast = { spotId, fetchedAt: this.clock.now(), source: 'open-meteo', hours };
    await this.cache.save(forecast);
    return { forecast, stale: false };
  }
}
