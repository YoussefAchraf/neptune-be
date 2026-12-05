/**
 * LAYER    interface/presenters
 * ROLE     Moderation views (task 014): a spot with its region and review status (no submitter identity), a
 *          pollution report with its spot (no user identity), a moderator with their regions (super admin).
 */
import { photoUrl } from './PhotoPresenter';
import { presentSpot } from './SpotPresenter';
import type { Spot } from '../../domain/entities/Spot';
import type { IModerator, IReviewedSession } from '../../domain/interfaces/IModerationRepository';

export function presentReviewSpot(spot: Spot): ReturnType<typeof presentSpot> & { adminAreaCode: string; status: Spot['status']; createdAt: string } {
  return { ...presentSpot(spot), adminAreaCode: spot.adminAreaCode, status: spot.status, createdAt: spot.createdAt.toISOString() };
}

export function presentReviewSession(session: IReviewedSession): Record<string, unknown> {
  return {
    id: session.id,
    startedAt: session.startedAt.toISOString(),
    endedAt: session.endedAt.toISOString(),
    createdAt: session.createdAt.toISOString(),
    pollutionLevel: session.pollutionLevel,
    pollutionTypes: session.pollutionTypes,
    notes: session.notes,
    reviewStatus: session.reviewStatus,
    spot: session.spot,
    photos: session.photoIds.map((id) => ({ id, url: photoUrl(id) })),
  };
}

export function presentModerator(moderator: IModerator): IModerator {
  return { userId: moderator.userId, email: moderator.email, displayName: moderator.displayName, regions: moderator.regions };
}
