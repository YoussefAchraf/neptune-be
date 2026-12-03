/**
 * LAYER    infrastructure/repositories
 * ROLE     Reads bounded export batches and persists audit rows.
 */
import type { ExportCursor, ExportRow, IExportRepository } from '../../domain/interfaces/IExportRepository';
import type { PrismaClient } from '../../generated/prisma/client';

export class PgExportRepository implements IExportRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async batch(from: Date, to: Date, after?: ExportCursor): Promise<ExportRow[]> {
    return this.prisma.surfSession.findMany({
      where: { startedAt: { gte: from, lt: to }, ...(after ? { OR: [
        { startedAt: { gt: after.startedAt } }, { startedAt: after.startedAt, id: { gt: after.id } },
      ] } : {}) },
      orderBy: [{ startedAt: 'asc' }, { id: 'asc' }], take: 1000,
      select: { id: true, userId: true, startedAt: true, endedAt: true, durationMinutes: true, swimmersCount: true,
        watermenCount: true, fishingBoatsCount: true, leisureBoatsCount: true, sailingBoatsCount: true,
        productsUsed: true, pollutionLevel: true, pollutionTypes: true, reviewStatus: true,
        spot: { select: { name: true, city: true, countryCode: true, adminAreaCode: true, lat: true, lng: true } } },
    });
  }

  async audit(userId: string, from: Date, to: Date, rowCount: number): Promise<void> {
    await this.prisma.exportAudit.create({ data: { userId, format: 'csv', filters: { from: from.toISOString(), to: to.toISOString() }, rowCount } });
  }
}
