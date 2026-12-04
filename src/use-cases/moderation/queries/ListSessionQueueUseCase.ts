/**
 * LAYER    use-cases/moderation/queries
 * ROLE     GET /v1/moderation/surf-sessions (task 014): pollution reports of the caller's regions by review
 *          status (unreviewed by default), oldest first, keyset pages, without user identity.
 */
import type { ReviewStatus } from '../../../domain/entities/SurfSession';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IModerationCursor, IModerationRepository, IReviewedSession } from '../../../domain/interfaces/IModerationRepository';
import { moderationScope, page } from '../moderationScope';
import type { IQueuePage } from '../moderationScope';

export class ListSessionQueueUseCase {
  constructor(private readonly moderation: IModerationRepository) {}

  async execute(actor: IAccessTokenClaims, status: ReviewStatus, limit: number, cursor?: IModerationCursor): Promise<IQueuePage<IReviewedSession>> {
    const scope = await moderationScope(actor, this.moderation);
    return page(await this.moderation.listSessions(status, scope, limit + 1, cursor), limit);
  }
}
