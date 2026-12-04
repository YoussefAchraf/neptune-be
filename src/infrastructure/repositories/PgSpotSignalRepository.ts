/**
 * LAYER    infrastructure/repositories
 * ROLE     Implements ISpotSignalRepository with SQL aggregates (task 021) over surf_sessions of verified spots.
 * RULES    A "pollution report" is a session whose pollution_level is not 'none'; sessions a moderator rejected
 *          are never counted. Counts are cast to int. Index surf_sessions(spot_id, started_at) serves the scans.
 */
import type { IRecentSpotSignal, ISpotSignalCounts, ISpotSignalRepository } from '../../domain/interfaces/ISpotSignalRepository';
import type { PrismaClient } from '../../generated/prisma/client';

export class PgSpotSignalRepository implements ISpotSignalRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async recent(since: Date, limit: number): Promise<IRecentSpotSignal[]> {
    return this.prisma.$queryRaw<IRecentSpotSignal[]>`
      SELECT s.spot_id AS "spotId", count(*)::int AS reports, max(s.started_at) AS "latestAt"
      FROM surf_sessions s JOIN spots sp ON sp.id = s.spot_id
      WHERE sp.status = 'verified' AND s.started_at >= ${since} AND s.pollution_level <> 'none' AND s.review_status <> 'rejected'
      GROUP BY s.spot_id ORDER BY "latestAt" DESC LIMIT ${limit}`;
  }

  async forSpot(spotId: string, recentSince: Date, trendSince: Date): Promise<ISpotSignalCounts> {
    const [sessions, health] = await Promise.all([
      this.prisma.$queryRaw<Omit<ISpotSignalCounts, 'health'>[]>`
        SELECT (count(*) FILTER (WHERE s.pollution_level <> 'none' AND s.started_at >= ${recentSince}))::int AS "recentReports",
               max(s.started_at) FILTER (WHERE s.pollution_level <> 'none') AS "latestReportAt",
               count(*)::int AS sessions,
               (count(*) FILTER (WHERE s.pollution_level <> 'none'))::int AS "pollutionReports",
               (count(*) FILTER (WHERE 'debris' = ANY (s.pollution_types)))::int AS debris,
               (count(*) FILTER (WHERE 'chemical' = ANY (s.pollution_types)))::int AS chemical,
               (count(*) FILTER (WHERE 'bacteriological' = ANY (s.pollution_types)))::int AS bacteriological
        FROM surf_sessions s
        WHERE s.spot_id = ${spotId}::uuid AND s.started_at >= ${trendSince} AND s.review_status <> 'rejected'`,
      this.prisma.$queryRaw<ISpotSignalCounts['health'][]>`
        SELECT count(*)::int AS reports,
               (count(*) FILTER (WHERE 'otitis' = ANY (h.symptoms)))::int AS otitis,
               (count(*) FILTER (WHERE 'gastroenteritis' = ANY (h.symptoms)))::int AS gastroenteritis,
               (count(*) FILTER (WHERE 'skin_irritation' = ANY (h.symptoms)))::int AS "skinIrritation",
               (count(*) FILTER (WHERE 'none' = ANY (h.symptoms)))::int AS none
        FROM surf_sessions s JOIN health_follow_ups h ON h.surf_session_id = s.id
        WHERE s.spot_id = ${spotId}::uuid AND s.started_at >= ${trendSince} AND s.review_status <> 'rejected'`,
    ]);
    const empty = { recentReports: 0, latestReportAt: null, sessions: 0, pollutionReports: 0, debris: 0, chemical: 0, bacteriological: 0 };
    return { ...(sessions[0] ?? empty), health: health[0] ?? { reports: 0, otitis: 0, gastroenteritis: 0, skinIrritation: 0, none: 0 } };
  }
}
