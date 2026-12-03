/**
 * LAYER    infrastructure/services
 * ROLE     Joins marine and weather forecasts on UTC Unix timestamps.
 */
import { z } from 'zod';
import type { ForecastHour } from '../../domain/entities/SpotForecast';
import type { IForecastProvider } from '../../domain/interfaces/IForecastProvider';

const marineFields = ["wave_height","wave_period","wave_direction","swell_wave_height","swell_wave_period","swell_wave_direction","sea_level_height_msl","sea_surface_temperature"] as const;
const weatherFields = ["wind_speed_10m","wind_gusts_10m","wind_direction_10m"] as const;
const payload = z.object({ hourly: z.object({ time: z.array(z.number().int()) }).catchall(z.array(z.number().nullable())) });

export class OpenMeteoForecastProvider implements IForecastProvider {
  constructor(private readonly weatherBaseUrl: string, private readonly marineBaseUrl: string) {}

  async fetch(lat: number, lng: number, timezone: string): Promise<ForecastHour[]> {
    const signal = AbortSignal.timeout(5000);
    const [marine, weather] = await Promise.all([
      this.hourly(this.marineBaseUrl, '/v1/marine', marineFields, lat, lng, timezone, signal),
      this.hourly(this.weatherBaseUrl, '/v1/forecast', weatherFields, lat, lng, timezone, signal),
    ]);
    const weatherIndex = new Map(weather.time.map((time, index) => [time, index]));
    return marine.time.slice(0, 168).map((time, index) => {
      const windIndex = weatherIndex.get(time) ?? -1;
      return {
        time: new Date(time * 1000).toISOString(),
        waveHeightM: marine['wave_height']?.[index] ?? null,
        wavePeriodS: marine['wave_period']?.[index] ?? null,
        waveDirectionDeg: marine['wave_direction']?.[index] ?? null,
        swellHeightM: marine['swell_wave_height']?.[index] ?? null,
        swellPeriodS: marine['swell_wave_period']?.[index] ?? null,
        swellDirectionDeg: marine['swell_wave_direction']?.[index] ?? null,
        seaLevelHeightM: marine['sea_level_height_msl']?.[index] ?? null,
        seaSurfaceTemperatureC: marine['sea_surface_temperature']?.[index] ?? null,
        windSpeedKmh: weather['wind_speed_10m']?.[windIndex] ?? null,
        windGustsKmh: weather['wind_gusts_10m']?.[windIndex] ?? null,
        windDirectionDeg: weather['wind_direction_10m']?.[windIndex] ?? null,
      };
    });
  }

  private async hourly(base: string, path: string, fields: readonly string[], lat: number, lng: number, timezone: string, signal: AbortSignal): Promise<z.infer<typeof payload>['hourly']> {
    const url = new URL(path, base);
    url.search = new URLSearchParams({ latitude: String(lat), longitude: String(lng), timezone,
      hourly: fields.join(','), timeformat: 'unixtime', forecast_hours: '168' }).toString();
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error('Open-Meteo request failed');
    return payload.parse(await response.json()).hourly;
  }
}
