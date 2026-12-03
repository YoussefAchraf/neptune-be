/**
 * LAYER    domain/interfaces
 * ROLE     Reads and replaces the spot forecast cache.
 */
import type { ISpotForecast } from '../entities/SpotForecast';

export interface ISpotForecastRepository {
  findBySpotId(spotId: string): Promise<ISpotForecast | null>;
  save(forecast: ISpotForecast): Promise<void>;
}
