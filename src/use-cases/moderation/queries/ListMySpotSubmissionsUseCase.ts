/**
 * LAYER    use-cases/moderation/queries
 * ROLE     GET /v1/spots/submissions (task 014): the caller's suggested spots and their review status, newest
 *          first (at most 50).
 */
import type { Spot } from '../../../domain/entities/Spot';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IModerationRepository } from '../../../domain/interfaces/IModerationRepository';

export class ListMySpotSubmissionsUseCase {
  constructor(private readonly moderation: IModerationRepository) {}

  async execute(actor: IAccessTokenClaims): Promise<Spot[]> {
    return this.moderation.listSubmittedBy(actor.userId, 50);
  }
}
