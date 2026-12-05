/**
 * LAYER    use-cases/moderation/commands
 * ROLE     POST /v1/spots (task 014, Q-010 b): any signed-in user suggests a spot; it stays `pending` (not on
 *          the public map) until a moderator of its region approves it.
 * RULES    Same (countryCode, city, name) as an existing spot (any status) -> 409. Coordinates are kept to 5
 *          decimals (about 1 m). The timezone must be a real IANA zone (it converts logged local times).
 */
import type { Spot } from '../../../domain/entities/Spot';
import { AppError } from '../../../domain/errors/AppError';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IIdGenerator } from '../../../domain/interfaces/IIdGenerator';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IModerationRepository } from '../../../domain/interfaces/IModerationRepository';

export type SpotSubmission = Pick<Spot, 'name' | 'city' | 'countryCode' | 'adminAreaCode' | 'lat' | 'lng' | 'timezone' | 'seabed' | 'breakType'>;

function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

const round5 = (value: number): number => Math.round(value * 1e5) / 1e5;

export class SubmitSpotUseCase {
  constructor(private readonly moderation: IModerationRepository, private readonly ids: IIdGenerator, private readonly clock: IClock,
    private readonly logger: ILogger) {}

  async execute(actor: IAccessTokenClaims, input: SpotSubmission): Promise<Spot> {
    if (!isTimeZone(input.timezone)) throw AppError.validation({ timezone: 'validation.timezone' });
    const now = this.clock.now();
    const spot: Spot = {
      id: this.ids.next(),
      name: input.name.trim(),
      city: input.city.trim(),
      countryCode: input.countryCode.toUpperCase(),
      adminAreaCode: input.adminAreaCode.trim().toUpperCase(),
      lat: round5(input.lat),
      lng: round5(input.lng),
      timezone: input.timezone,
      seabed: input.seabed,
      breakType: input.breakType,
      status: 'pending',
      submittedBy: actor.userId,
      verifiedBy: null,
      createdAt: now,
      updatedAt: now,
    };
    if ((await this.moderation.createSpot(spot)) === 'duplicate') throw AppError.conflict('A spot with this name already exists in this city');
    this.logger.info('spot.submitted', { userId: actor.userId, spotId: spot.id, countryCode: spot.countryCode, adminAreaCode: spot.adminAreaCode });
    return spot;
  }
}
