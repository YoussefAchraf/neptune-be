/**
 * LAYER    use-cases/moderation/commands
 * ROLE     POST /v1/moderation/surf-sessions/{id}/validate|reject (task 014, Q-011): a flagged pollution report
 *          (reviewStatus unreviewed) of the moderator's regions is validated or rejected. Only reviewStatus
 *          changes - the observation itself is never edited.
 * RULES    Outside the regions = 404. Not unreviewed (not flagged, or already reviewed) = 409. Audit log.
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IModerationRepository, IReviewedSession, SessionDecision } from '../../../domain/interfaces/IModerationRepository';
import { moderationScope } from '../moderationScope';

export class ReviewSessionUseCase {
  constructor(private readonly moderation: IModerationRepository, private readonly logger: ILogger) {}

  async execute(actor: IAccessTokenClaims, sessionId: string, decision: SessionDecision): Promise<IReviewedSession> {
    const scope = await moderationScope(actor, this.moderation);
    const session = await this.moderation.findSession(sessionId, scope);
    if (!session) throw AppError.notFound('Surf session');
    if (session.reviewStatus !== 'unreviewed' || !(await this.moderation.reviewSession(sessionId, decision))) {
      throw AppError.conflict('This report is not waiting for a review');
    }
    this.logger.info('moderation.session_reviewed', { moderatorId: actor.userId, action: decision, surfSessionId: sessionId });
    return { ...session, reviewStatus: decision };
  }
}
