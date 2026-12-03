/**
 * LAYER    infrastructure/repositories
 * ROLE     Stores normalized forecast hours in PostgreSQL.
 */
import { z } from 'zod';
import type { ISpotForecast } from '../../domain/entities/SpotForecast';
import type { ISpotForecastRepository } from '../../domain/interfaces/ISpotForecastRepository';
import type { PrismaClient } from '../../generated/prisma/client';

const measurement = z.number().nullable();
const hours = z.array(z.strictObject({
  time: z.iso.datetime(),
  waveHeightM: measurement,
  wavePeriodS: measurement,
  waveDirectionDeg: measurement,
  swellHeightM: measurement,
  swellPeriodS: measurement,
  swellDirectionDeg: measurement,
  windSpeedKmh: measurement,
  windGustsKmh: measurement,
  windDirectionDeg: measurement,
  seaLevelHeightM: measurement,
  seaSurfaceTemperatureC: measurement,
})).max(168);

export class PgSpotForecastRepository implements ISpotForecastRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findBySpotId(spotId: string): Promise<ISpotForecast | null> {
    const row = await this.prisma.spotForecast.findUnique({ where: { spotId } });
    if (!row) return null;
    return { spotId, fetchedAt: row.fetchedAt, source: 'open-meteo', hours: hours.parse(row.hours) };
  }

  async save(forecast: ISpotForecast): Promise<void> {
    const { spotId, ...data } = forecast;
    await this.prisma.spotForecast.upsert({ where: { spotId }, create: forecast, update: data });
  }
}
