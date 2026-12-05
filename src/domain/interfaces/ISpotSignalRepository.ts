/**
 * LAYER    domain/interfaces (PORT)
 * ROLE     Community water-quality signal of verified spots (task 021): recent pollution reports and symptom
 *          counts, aggregated over surf sessions. Implemented by PgSpotSignalRepository.
 * RULES    Aggregates only - never a user id, a session id, a note or a photo. Sessions rejected by a moderator
 *          are left out. Health counts come raw; the use case suppresses groups below the minimum size.
 */
export interface IRecentSpotSignal {
  spotId: string;
  reports: number;
  latestAt: Date;
}

export interface ISpotSignalCounts {
  recentReports: number;
  latestReportAt: Date | null;
  sessions: number;
  pollutionReports: number;
  debris: number;
  chemical: number;
  bacteriological: number;
  health: { reports: number; otitis: number; gastroenteritis: number; skinIrritation: number; none: number };
}

export interface ISpotSignalRepository {
  /** Verified spots with at least one pollution report started at or after `since` (most recent first). */
  recent(since: Date, limit: number): Promise<IRecentSpotSignal[]>;
  /** Counts for one spot: "recent" since `recentSince`, the rest since `trendSince`. */
  forSpot(spotId: string, recentSince: Date, trendSince: Date): Promise<ISpotSignalCounts>;
}
