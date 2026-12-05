/**
 * LAYER    infrastructure/repositories
 * ROLE     Implements ISpotSignalRepository with SQL aggregates (task 021) over surf_sessions of verified spots,
 *          plus the anonymous community reports sent from the terminal (task 028, community_reports).
 * RULES    A "pollution report" is a session whose pollution_level is not 'none', or a community report;
 *          sessions a moderator rejected are never counted. Community reports never count as sessions nor in
 *          symptom counts. Counts are cast to int. Indexes surf_sessions(spot_id, started_at) and
 *          community_reports(spot_id, created_at) serve the scans.
 */
import type { ICommunityReport, IRecentSpotSignal, ISpotSignalCounts, ISpotSignalRepository } from '../../domain/interfaces/ISpotSignalRepository';
import type { PrismaClient } from '../../generated/prisma/client';

type PollutionCounts = Omit<ISpotSignalCounts, 'health'>;

const EMPTY_COUNTS: PollutionCounts = { recentReports: 0, latestReportAt: null, sessions: 0, pollutionReports: 0, debris: 0, chemical: 0, bacteriological: 0 };

function latest(a: Date | null, b: Date | null): Date | null {
  if (!a) return b;
  if (!b) return a;
  return a.getTime() >= b.getTime() ? a : b;
}

export class PgSpotSignalRepository implements ISpotSignalRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async recent(since: Date, limit: number): Promise<IRecentSpotSignal[]> {
    return this.prisma.$queryRaw<IRecentSpotSignal[]>`
      SELECT r.spot_id AS "spotId", sum(r.reports)::int AS reports, max(r.latest_at) AS "latestAt"
      FROM (
        SELECT s.spot_id, count(*) AS reports, max(s.started_at) AS latest_at
        FROM surf_sessions s
        WHERE s.started_at >= ${since} AND s.pollution_level <> 'none' AND s.review_status <> 'rejected'
        GROUP BY s.spot_id
        UNION ALL
        SELECT c.spot_id, count(*) AS reports, max(c.created_at) AS latest_at
        FROM community_reports c
        WHERE c.created_at >= ${since}
        GROUP BY c.spot_id
      ) r JOIN spots sp ON sp.id = r.spot_id
      WHERE sp.status = 'verified'
      GROUP BY r.spot_id ORDER BY "latestAt" DESC LIMIT ${limit}`;
  }

  async forSpot(spotId: string, recentSince: Date, trendSince: Date): Promise<ISpotSignalCounts> {
    const [sessions, community, health] = await Promise.all([
      this.prisma.$queryRaw<PollutionCounts[]>`
        SELECT (count(*) FILTER (WHERE s.pollution_level <> 'none' AND s.started_at >= ${recentSince}))::int AS "recentReports",
               max(s.started_at) FILTER (WHERE s.pollution_level <> 'none') AS "latestReportAt",
               count(*)::int AS sessions,
               (count(*) FILTER (WHERE s.pollution_level <> 'none'))::int AS "pollutionReports",
               (count(*) FILTER (WHERE 'debris' = ANY (s.pollution_types)))::int AS debris,
               (count(*) FILTER (WHERE 'chemical' = ANY (s.pollution_types)))::int AS chemical,
               (count(*) FILTER (WHERE 'bacteriological' = ANY (s.pollution_types)))::int AS bacteriological
        FROM surf_sessions s
        WHERE s.spot_id = ${spotId}::uuid AND s.started_at >= ${trendSince} AND s.review_status <> 'rejected'`,
      this.prisma.$queryRaw<PollutionCounts[]>`
        SELECT (count(*) FILTER (WHERE c.created_at >= ${recentSince}))::int AS "recentReports",
               max(c.created_at) AS "latestReportAt",
               0 AS sessions,
               count(*)::int AS "pollutionReports",
               (count(*) FILTER (WHERE 'debris' = ANY (c.types)))::int AS debris,
               (count(*) FILTER (WHERE 'chemical' = ANY (c.types)))::int AS chemical,
               (count(*) FILTER (WHERE 'bacteriological' = ANY (c.types)))::int AS bacteriological
        FROM community_reports c
        WHERE c.spot_id = ${spotId}::uuid AND c.created_at >= ${trendSince}`,
      this.prisma.$queryRaw<ISpotSignalCounts['health'][]>`
        SELECT count(*)::int AS reports,
               (count(*) FILTER (WHERE 'otitis' = ANY (h.symptoms)))::int AS otitis,
               (count(*) FILTER (WHERE 'gastroenteritis' = ANY (h.symptoms)))::int AS gastroenteritis,
               (count(*) FILTER (WHERE 'skin_irritation' = ANY (h.symptoms)))::int AS "skinIrritation",
               (count(*) FILTER (WHERE 'none' = ANY (h.symptoms)))::int AS none
        FROM surf_sessions s JOIN health_follow_ups h ON h.surf_session_id = s.id
        WHERE s.spot_id = ${spotId}::uuid AND s.started_at >= ${trendSince} AND s.review_status <> 'rejected'`,
    ]);
    const own = sessions[0] ?? EMPTY_COUNTS;
    const anonymous = community[0] ?? EMPTY_COUNTS;
    return {
      recentReports: own.recentReports + anonymous.recentReports,
      latestReportAt: latest(own.latestReportAt, anonymous.latestReportAt),
      sessions: own.sessions,
      pollutionReports: own.pollutionReports + anonymous.pollutionReports,
      debris: own.debris + anonymous.debris,
      chemical: own.chemical + anonymous.chemical,
      bacteriological: own.bacteriological + anonymous.bacteriological,
      health: health[0] ?? { reports: 0, otitis: 0, gastroenteritis: 0, skinIrritation: 0, none: 0 },
    };
  }

  async addCommunityReport(report: ICommunityReport): Promise<void> {
    await this.prisma.communityReport.create({
      data: { id: report.id, spotId: report.spotId, types: report.types, source: report.source, createdAt: report.createdAt },
    });
  }

  async purgeCommunityReports(before: Date): Promise<number> {
    const result = await this.prisma.communityReport.deleteMany({ where: { createdAt: { lt: before } } });
    return result.count;
  }
}
