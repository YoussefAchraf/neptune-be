/**
 * LAYER    domain/interfaces
 * ROLE     Moderation storage (task 014): moderator regions, spot submissions and the review queues.
 * RULES    A scope of null means every region (super admin); an empty list means nothing. Queue reads never
 *          return a user identity. Status changes are conditional (only from pending / unreviewed), so two
 *          moderators deciding at the same time cannot both win.
 */
import type { Spot } from '../entities/Spot';
import type { POLLUTION_LEVELS, POLLUTION_TYPES, ReviewStatus } from '../entities/SurfSession';

export interface IModeratorRegion {
  countryCode: string;
  adminAreaCode: string;
}

/** null = every region (super admin). */
export type ModerationScope = readonly IModeratorRegion[] | null;

export interface IModerationCursor {
  createdAt: Date;
  id: string;
}

export interface IModerator {
  userId: string;
  email: string;
  displayName: string;
  regions: IModeratorRegion[];
}

/** A surf session as a moderator sees it: the report and its spot, no user identity. */
export interface IReviewedSession {
  id: string;
  startedAt: Date;
  endedAt: Date;
  createdAt: Date;
  pollutionLevel: (typeof POLLUTION_LEVELS)[number];
  pollutionTypes: (typeof POLLUTION_TYPES)[number][];
  notes: string | null;
  reviewStatus: ReviewStatus;
  spot: { id: string; name: string; city: string; countryCode: string; adminAreaCode: string };
  /** Pollution photos of the report (task 015), oldest first. */
  photoIds: string[];
}

export type SpotDecision = 'verified' | 'rejected';
export type SessionDecision = 'validated' | 'rejected';

export interface IModerationRepository {
  regionsOf(userId: string): Promise<IModeratorRegion[]>;
  replaceRegions(userId: string, regions: readonly IModeratorRegion[]): Promise<void>;
  /** Users whose platform role is moderator, with their regions, by display name. */
  listModerators(): Promise<IModerator[]>;
  /** 'duplicate' when (countryCode, city, name) is taken. */
  createSpot(spot: Spot): Promise<'created' | 'duplicate'>;
  listSubmittedBy(userId: string, limit: number): Promise<Spot[]>;
  listSpots(status: Spot['status'], scope: ModerationScope, limit: number, cursor?: IModerationCursor): Promise<Spot[]>;
  findSpot(id: string, scope: ModerationScope): Promise<Spot | null>;
  /** Only a pending spot changes; false = it was not pending any more. */
  decideSpot(id: string, decision: SpotDecision, moderatorId: string, now: Date): Promise<boolean>;
  listSessions(status: ReviewStatus, scope: ModerationScope, limit: number, cursor?: IModerationCursor): Promise<IReviewedSession[]>;
  findSession(id: string, scope: ModerationScope): Promise<IReviewedSession | null>;
  /** Only an unreviewed session changes; false = it was not unreviewed any more. */
  reviewSession(id: string, decision: SessionDecision): Promise<boolean>;
}
