/**
 * LAYER    infrastructure/repositories
 * ROLE     Implements IAnalyticsRepository with SQL aggregates (task 011). Every query reads
 *          surf_sessions s JOIN spots sp with the same WHERE: started_at in [from, to), the organization regions
 *          (sessionScope.spotRegionSql) and the optional spot.
 * RULES    $queryRaw with Prisma.sql tagged templates only - values are bound parameters, never concatenated.
 *          Counts are cast to int (Postgres bigint would come back as BigInt). Months are UTC calendar months.
 *          Index surf_sessions(started_at) serves the range scan (migration 011).
 */
import { spotRegionSql } from './sessionScope';
import { BATHING_SEASON_FIRST_MONTH, BATHING_SEASON_LAST_MONTH } from '../../domain/constants/bathingSeason';
import type {
  IAnalyticsFilter,
  IAnalyticsRepository,
  IAnalyticsSummary,
  ICountByKey,
  IHealthMonth,
  IMonthAggregate,
  ISeasonMonth,
  ISeasonSpot,
  ISpotAggregate,
} from '../../domain/interfaces/IAnalyticsRepository';
import type { PrismaClient } from '../../generated/prisma/client';
import { Prisma } from '../../generated/prisma/client';

const MONTH = Prisma.sql`to_char(date_trunc('month', s.started_at AT TIME ZONE 'UTC'), 'YYYY-MM')`;

function where(filter: IAnalyticsFilter): Prisma.Sql {
  const spot = filter.spotId ? Prisma.sql`AND s.spot_id = ${filter.spotId}::uuid` : Prisma.empty;
  return Prisma.sql`s.started_at >= ${filter.from} AND s.started_at < ${filter.to} AND ${spotRegionSql(filter.regions)} ${spot}`;
}

const FROM = Prisma.sql`FROM surf_sessions s JOIN spots sp ON sp.id = s.spot_id`;
/** Task 023: outside the bathing season (UTC calendar months, domain/constants/bathingSeason.ts). */
const OFF_SEASON = Prisma.sql`EXTRACT(MONTH FROM s.started_at AT TIME ZONE 'UTC') NOT BETWEEN ${BATHING_SEASON_FIRST_MONTH} AND ${BATHING_SEASON_LAST_MONTH}`;
/** A pollution report a moderator did not reject (tasks 021, 023). */
const REPORT = Prisma.sql`s.pollution_level <> 'none' AND s.review_status <> 'rejected'`;

export class PgAnalyticsRepository implements IAnalyticsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async summary(filter: IAnalyticsFilter): Promise<IAnalyticsSummary> {
    const [row] = await this.prisma.$queryRaw<{
      sessions: number; exposure: number; spots: number; contributors: number;
      swimmers: number | null; watermen: number | null; fishing: number | null; leisure: number | null; sailing: number | null;
    }[]>(Prisma.sql`
      SELECT count(*)::int AS sessions, coalesce(sum(s.duration_minutes), 0)::int AS exposure,
             count(DISTINCT s.spot_id)::int AS spots, count(DISTINCT s.user_id)::int AS contributors,
             round(avg(s.swimmers_count)::numeric, 1)::float8 AS swimmers, round(avg(s.watermen_count)::numeric, 1)::float8 AS watermen,
             round(avg(s.fishing_boats_count)::numeric, 1)::float8 AS fishing, round(avg(s.leisure_boats_count)::numeric, 1)::float8 AS leisure,
             round(avg(s.sailing_boats_count)::numeric, 1)::float8 AS sailing
      ${FROM} WHERE ${where(filter)}`);
    return {
      sessions: row?.sessions ?? 0,
      exposureMinutes: row?.exposure ?? 0,
      activeSpots: row?.spots ?? 0,
      contributors: row?.contributors ?? 0,
      averages: { swimmers: row?.swimmers ?? null, watermen: row?.watermen ?? null, fishingBoats: row?.fishing ?? null, leisureBoats: row?.leisure ?? null, sailingBoats: row?.sailing ?? null },
    };
  }

  async spots(filter: IAnalyticsFilter, limit: number): Promise<ISpotAggregate[]> {
    return this.prisma.$queryRaw<ISpotAggregate[]>(Prisma.sql`
      SELECT sp.id AS "spotId", sp.name, sp.city, sp.country_code AS "countryCode", sp.admin_area_code AS "adminAreaCode",
             sp.lat, sp.lng, count(*)::int AS sessions, coalesce(sum(s.duration_minutes), 0)::int AS "exposureMinutes",
             (count(*) FILTER (WHERE s.pollution_level IN ('moderate', 'high')))::int AS "pollutedSessions"
      ${FROM} WHERE ${where(filter)}
      GROUP BY sp.id ORDER BY sessions DESC, sp.name ASC LIMIT ${limit}`);
  }

  async exposureByMonth(filter: IAnalyticsFilter): Promise<IMonthAggregate[]> {
    return this.prisma.$queryRaw<IMonthAggregate[]>(Prisma.sql`
      SELECT ${MONTH} AS month, count(*)::int AS sessions, coalesce(sum(s.duration_minutes), 0)::int AS "exposureMinutes"
      ${FROM} WHERE ${where(filter)} GROUP BY 1 ORDER BY 1`);
  }

  async products(filter: IAnalyticsFilter): Promise<ICountByKey[]> {
    return this.prisma.$queryRaw<ICountByKey[]>(Prisma.sql`
      SELECT p::text AS key, count(*)::int AS sessions
      ${FROM} CROSS JOIN LATERAL unnest(s.products_used) AS p WHERE ${where(filter)}
      GROUP BY p ORDER BY sessions DESC, key ASC`);
  }

  async pollution(filter: IAnalyticsFilter): Promise<{ levels: ICountByKey[]; types: ICountByKey[] }> {
    const [levels, types] = await Promise.all([
      this.prisma.$queryRaw<ICountByKey[]>(Prisma.sql`
        SELECT s.pollution_level::text AS key, count(*)::int AS sessions ${FROM} WHERE ${where(filter)} GROUP BY 1 ORDER BY 1`),
      this.prisma.$queryRaw<ICountByKey[]>(Prisma.sql`
        SELECT t::text AS key, count(*)::int AS sessions ${FROM} CROSS JOIN LATERAL unnest(s.pollution_types) AS t
        WHERE ${where(filter)} GROUP BY t ORDER BY sessions DESC, key ASC`),
    ]);
    return { levels, types };
  }

  async healthByMonth(filter: IAnalyticsFilter): Promise<IHealthMonth[]> {
    return this.prisma.$queryRaw<IHealthMonth[]>(Prisma.sql`
      SELECT ${MONTH} AS month, count(*)::int AS reports,
             (count(*) FILTER (WHERE 'otitis' = ANY (h.symptoms)))::int AS otitis,
             (count(*) FILTER (WHERE 'gastroenteritis' = ANY (h.symptoms)))::int AS gastroenteritis,
             (count(*) FILTER (WHERE 'skin_irritation' = ANY (h.symptoms)))::int AS "skinIrritation",
             (count(*) FILTER (WHERE 'none' = ANY (h.symptoms)))::int AS none
      ${FROM} JOIN health_follow_ups h ON h.surf_session_id = s.id
      WHERE ${where(filter)} GROUP BY 1 ORDER BY 1`);
  }

  async seasonMonths(filter: IAnalyticsFilter): Promise<ISeasonMonth[]> {
    return this.prisma.$queryRaw<ISeasonMonth[]>(Prisma.sql`
      SELECT ${MONTH} AS month, count(*)::int AS sessions, coalesce(sum(s.duration_minutes), 0)::int AS "exposureMinutes",
             (count(*) FILTER (WHERE ${REPORT}))::int AS "pollutionReports",
             (count(*) FILTER (WHERE ${REPORT} AND 'debris' = ANY (s.pollution_types)))::int AS debris,
             (count(*) FILTER (WHERE ${REPORT} AND 'chemical' = ANY (s.pollution_types)))::int AS chemical,
             (count(*) FILTER (WHERE ${REPORT} AND 'bacteriological' = ANY (s.pollution_types)))::int AS bacteriological
      ${FROM} WHERE ${where(filter)} GROUP BY 1 ORDER BY 1`);
  }

  async contributorsBySeason(filter: IAnalyticsFilter): Promise<{ inSeason: number; offSeason: number }> {
    const [row] = await this.prisma.$queryRaw<{ inSeason: number; offSeason: number }[]>(Prisma.sql`
      SELECT (count(DISTINCT s.user_id) FILTER (WHERE NOT (${OFF_SEASON})))::int AS "inSeason",
             (count(DISTINCT s.user_id) FILTER (WHERE ${OFF_SEASON}))::int AS "offSeason"
      ${FROM} WHERE ${where(filter)}`);
    return row ?? { inSeason: 0, offSeason: 0 };
  }

  async topOffSeasonSpots(filter: IAnalyticsFilter, limit: number): Promise<ISeasonSpot[]> {
    return this.prisma.$queryRaw<ISeasonSpot[]>(Prisma.sql`
      SELECT sp.name, sp.city, sp.country_code AS "countryCode", count(*)::int AS sessions,
             coalesce(sum(s.duration_minutes), 0)::int AS "exposureMinutes", (count(*) FILTER (WHERE ${REPORT}))::int AS "pollutionReports"
      ${FROM} WHERE ${where(filter)} AND ${OFF_SEASON}
      GROUP BY sp.id ORDER BY sessions DESC, sp.name ASC LIMIT ${limit}`);
  }
}
