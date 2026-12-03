/**
 * LAYER    infrastructure/repositories
 * ROLE     Implements owner-scoped persistence and descending keyset pagination.
 */
import { SurfSession } from '../../domain/entities/SurfSession';
import type { SessionRecord } from '../../domain/entities/SurfSession';
import type { ISessionCursor, ISurfSessionRepository } from '../../domain/interfaces/ISurfSessionRepository';
import { Prisma } from '../../generated/prisma/client';
import type { PrismaClient, SurfSession as SessionRow } from '../../generated/prisma/client';

function hydrate(row: SessionRow): SurfSession {
  return SurfSession.hydrate({ ...row, forecastAtSession: row.forecastAtSession as SessionRecord['forecastAtSession'] });
}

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
}
