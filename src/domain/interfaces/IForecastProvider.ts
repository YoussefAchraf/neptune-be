/**
 * LAYER    domain/interfaces
 * ROLE     Supplies normalized UTC forecast hours for spot coordinates.
 */
import type { ForecastHour } from '../entities/SpotForecast';

export interface IForecastProvider {
  fetch(lat: number, lng: number, timezone: string): Promise<ForecastHour[]>;
}
