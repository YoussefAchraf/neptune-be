/**
 * LAYER    use-cases/surf-sessions
 * ROLE     Owner-scoped surf session application logic.
 */
import type { SurfSession } from '../../../domain/entities/SurfSession';
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IPhotoStore } from '../../../domain/interfaces/IPhotoStore';
import type { ISpotReadRepository } from '../../../domain/interfaces/ISpotReadRepository';
import type { ISurfSessionRepository } from '../../../domain/interfaces/ISurfSessionRepository';
import { spotLocalTime } from '../../../domain/services/spotLocalTime';
import type { SessionInput } from '../SessionInput';

export class UpdateSessionUseCase {
  constructor(private readonly sessions: ISurfSessionRepository, private readonly spots: ISpotReadRepository,
    private readonly clock: IClock, private readonly photos: IPhotoStore) {}

  async execute(userId: string, id: string, input: Partial<SessionInput>): Promise<SurfSession> {
    const session = await this.sessions.findOwned(userId, id);
    if (!session) throw AppError.notFound('Session');
    const { date, startTime, endTime, ...details } = input;
    const record = session.record;
    let { startedAt, endedAt } = record;
    if (date !== undefined || startTime !== undefined || endTime !== undefined || details.spotId !== undefined) {
      const previousSpot = await this.spots.findVerifiedById(record.spotId);
      const spot = details.spotId === undefined ? previousSpot : await this.spots.findVerifiedById(details.spotId);
      if (!spot || !previousSpot) throw AppError.notFound('Spot');
      const local = new Intl.DateTimeFormat('sv-SE', { timeZone: previousSpot.timezone, year: 'numeric', month: '2-digit',
        day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      const start = local.format(startedAt);
      const end = local.format(endedAt);
      const localDate = date ?? start.slice(0, 10);
      startedAt = spotLocalTime(localDate, startTime ?? start.slice(11), spot.timezone, 'startTime');
      endedAt = spotLocalTime(localDate, endTime ?? end.slice(11), spot.timezone, 'endTime');
    }
    const changed = session.update({ ...record, ...details, startedAt, endedAt }, this.clock.now()).withPhotos(await this.photos.countForSession(id));
    if (!await this.sessions.updateOwned(userId, changed)) throw AppError.notFound('Session');
    return changed;
  }
}
