/**
 * LAYER    use-cases/surf-sessions
 * ROLE     Owner-scoped surf session application logic.
 */
import { SurfSession } from '../../../domain/entities/SurfSession';
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IIdGenerator } from '../../../domain/interfaces/IIdGenerator';
import type { ISpotForecastRepository } from '../../../domain/interfaces/ISpotForecastRepository';
import type { ISpotReadRepository } from '../../../domain/interfaces/ISpotReadRepository';
import type { ISurfSessionRepository } from '../../../domain/interfaces/ISurfSessionRepository';
import { spotLocalTime } from '../../../domain/services/spotLocalTime';
import type { SessionInput } from '../SessionInput';

export class CreateSessionUseCase {
  constructor(private readonly sessions: ISurfSessionRepository, private readonly spots: ISpotReadRepository,
    private readonly forecasts: ISpotForecastRepository, private readonly ids: IIdGenerator, private readonly clock: IClock) {}

  async execute(userId: string, input: SessionInput): Promise<SurfSession> {
    const { date, startTime, endTime, ...details } = input;
    const spot = await this.spots.findVerifiedById(details.spotId);
    if (!spot) throw AppError.notFound('Spot');
    const startedAt = spotLocalTime(date, startTime, spot.timezone, 'startTime');
    const endedAt = spotLocalTime(date, endTime, spot.timezone, 'endTime');
    const forecast = await this.forecasts.findBySpotId(spot.id);
    const distance = (time: string): number => Math.abs(Date.parse(time) - startedAt.getTime());
    const nearest = forecast?.hours.reduce<(typeof forecast.hours)[number] | null>((best, hour) =>
      best === null || distance(hour.time) < distance(best.time) ? hour : best, null) ?? null;
    const session = SurfSession.create(this.ids.next(), userId, { ...details, startedAt, endedAt }, nearest, this.clock.now());
    await this.sessions.create(session);
    return session;
  }
}
