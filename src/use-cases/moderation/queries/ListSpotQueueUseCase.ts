/**
 * LAYER    use-cases/moderation/queries
 * ROLE     GET /v1/moderation/spots (task 014): spots of the caller's regions by status (pending by default),
 *          oldest first, keyset pages.
 */
import type { Spot } from '../../../domain/entities/Spot';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IModerationCursor, IModerationRepository } from '../../../domain/interfaces/IModerationRepository';
import { moderationScope, page } from '../moderationScope';
import type { IQueuePage } from '../moderationScope';

export class ListSpotQueueUseCase {
  constructor(private readonly moderation: IModerationRepository) {}

  async execute(actor: IAccessTokenClaims, status: Spot['status'], limit: number, cursor?: IModerationCursor): Promise<IQueuePage<Spot>> {
    const scope = await moderationScope(actor, this.moderation);
    return page(await this.moderation.listSpots(status, scope, limit + 1, cursor), limit);
  }
}
