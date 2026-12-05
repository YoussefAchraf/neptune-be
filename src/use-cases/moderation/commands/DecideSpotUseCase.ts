/**
 * LAYER    use-cases/moderation/commands
 * ROLE     POST /v1/moderation/spots/{id}/approve|reject (task 014): a pending spot of the moderator's regions
 *          becomes verified (on the public map) or rejected.
 * RULES    Outside the regions = 404 (same as unknown). Not pending any more = 409. Audit log with the
 *          moderator id, the action and the spot id.
 */
import type { Spot } from '../../../domain/entities/Spot';
import { AppError } from '../../../domain/errors/AppError';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IModerationRepository, SpotDecision } from '../../../domain/interfaces/IModerationRepository';
import { moderationScope } from '../moderationScope';

export class DecideSpotUseCase {
  constructor(private readonly moderation: IModerationRepository, private readonly clock: IClock, private readonly logger: ILogger) {}

  async execute(actor: IAccessTokenClaims, spotId: string, decision: SpotDecision): Promise<Spot> {
    const scope = await moderationScope(actor, this.moderation);
    const spot = await this.moderation.findSpot(spotId, scope);
    if (!spot) throw AppError.notFound('Spot');
    const now = this.clock.now();
    if (spot.status !== 'pending' || !(await this.moderation.decideSpot(spotId, decision, actor.userId, now))) {
      throw AppError.conflict('This spot was already reviewed');
    }
    this.logger.info('moderation.spot_decided', { moderatorId: actor.userId, action: decision, spotId });
    return { ...spot, status: decision, verifiedBy: actor.userId, updatedAt: now };
  }
}
