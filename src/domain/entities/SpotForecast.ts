/**
 * LAYER    domain/entities
 * ROLE     Normalized hourly forecast and its cache timestamp.
 */
export type ForecastHour = {
  time: string;
  waveHeightM: number | null;
  wavePeriodS: number | null;
  waveDirectionDeg: number | null;
  swellHeightM: number | null;
  swellPeriodS: number | null;
  swellDirectionDeg: number | null;
  windSpeedKmh: number | null;
  windGustsKmh: number | null;
  windDirectionDeg: number | null;
  seaLevelHeightM: number | null;
  seaSurfaceTemperatureC: number | null;
};

export interface ISpotForecast {
  spotId: string;
  fetchedAt: Date;
  source: 'open-meteo';
  hours: ForecastHour[];
}
