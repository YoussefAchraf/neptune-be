/**
 * LAYER    infrastructure/repositories
 * ROLE     Implements owner-scoped persistence and descending keyset pagination.
 */
import { BATHING_SEASON_FIRST_MONTH, BATHING_SEASON_LAST_MONTH } from '../../domain/constants/bathingSeason';
import { SurfSession } from '../../domain/entities/SurfSession';
import type { SessionRecord } from '../../domain/entities/SurfSession';
import type { ILogbookTotals, ISessionCursor, ISurfSessionRepository } from '../../domain/interfaces/ISurfSessionRepository';
import { Prisma } from '../../generated/prisma/client';
import type { PrismaClient, SurfSession as SessionRow } from '../../generated/prisma/client';

function hydrate(row: SessionRow): SurfSession {
  return SurfSession.hydrate({ ...row, forecastAtSession: row.forecastAtSession as SessionRecord['forecastAtSession'] });
}

/** Outside the bathing season, by UTC calendar month (task 022). */
const OFF_SEASON = Prisma.sql`EXTRACT(MONTH FROM started_at AT TIME ZONE 'UTC') NOT BETWEEN ${BATHING_SEASON_FIRST_MONTH} AND ${BATHING_SEASON_LAST_MONTH}`;

export class PgSurfSessionRepository implements ISurfSessionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(session: SurfSession): Promise<void> {
    const { forecastAtSession, ...record } = session.record;
    await this.prisma.surfSession.create({ data: { ...record, forecastAtSession: forecastAtSession ?? Prisma.DbNull } });
  }

  async updateOwned(userId: string, session: SurfSession): Promise<boolean> {
    const { id, spotId, startedAt, endedAt, durationMinutes, swimmersCount, watermenCount, fishingBoatsCount,
      leisureBoatsCount, sailingBoatsCount, productsUsed, productsOther, pollutionLevel, pollutionTypes, notes,
      reviewStatus, updatedAt } = session.record;
    const result = await this.prisma.surfSession.updateMany({ where: { id, userId }, data: {
      spotId, startedAt, endedAt, durationMinutes, swimmersCount, watermenCount, fishingBoatsCount, leisureBoatsCount,
      sailingBoatsCount, productsUsed, productsOther, pollutionLevel, pollutionTypes, notes, reviewStatus, updatedAt,
    } });
    return result.count === 1;
  }

  async findOwned(userId: string, id: string): Promise<SurfSession | null> {
    const row = await this.prisma.surfSession.findUnique({ where: { id, userId } });
    return row ? hydrate(row) : null;
  }

  async listOwned(userId: string, limit: number, cursor?: ISessionCursor): Promise<SurfSession[]> {
    const rows = await this.prisma.surfSession.findMany({
      where: { userId, ...(cursor ? { OR: [
        { startedAt: { lt: cursor.startedAt } },
        { startedAt: cursor.startedAt, id: { lt: cursor.id } },
      ] } : {}) },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }], take: limit,
    });
    return rows.map(hydrate);
  }

  async summaryFor(userId: string, since: Date): Promise<ILogbookTotals> {
    const [totals, months, favorite] = await Promise.all([
      this.prisma.$queryRaw<{ sessions: number; minutes: number; spots: number; pollutionReports: number; offSeasonSessions: number; offSeasonMinutes: number; firstSessionAt: Date | null }[]>`
        SELECT count(*)::int AS sessions, coalesce(sum(duration_minutes), 0)::int AS minutes, count(DISTINCT spot_id)::int AS spots,
               (count(*) FILTER (WHERE pollution_level <> 'none'))::int AS "pollutionReports", min(started_at) AS "firstSessionAt",
               (count(*) FILTER (WHERE ${OFF_SEASON}))::int AS "offSeasonSessions",
               coalesce(sum(duration_minutes) FILTER (WHERE ${OFF_SEASON}), 0)::int AS "offSeasonMinutes"
        FROM surf_sessions WHERE user_id = ${userId}::uuid`,
      this.prisma.$queryRaw<{ month: string; sessions: number; minutes: number }[]>`
        SELECT to_char(date_trunc('month', started_at AT TIME ZONE 'UTC'), 'YYYY-MM') AS month, count(*)::int AS sessions,
               sum(duration_minutes)::int AS minutes
        FROM surf_sessions WHERE user_id = ${userId}::uuid AND started_at >= ${since}
        GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<{ id: string; name: string; sessions: number }[]>`
        SELECT sp.id, sp.name, count(*)::int AS sessions
        FROM surf_sessions ss JOIN spots sp ON sp.id = ss.spot_id
        WHERE ss.user_id = ${userId}::uuid
        GROUP BY sp.id, sp.name ORDER BY sessions DESC, max(ss.started_at) DESC LIMIT 1`,
    ]);
    const row = totals[0] ?? { sessions: 0, minutes: 0, spots: 0, pollutionReports: 0, offSeasonSessions: 0, offSeasonMinutes: 0, firstSessionAt: null };
    return { ...row, byMonth: months, favoriteSpot: favorite[0] ?? null };
  }
}
