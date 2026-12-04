/**
 * LAYER    infrastructure/repositories
 * ROLE     Reads bounded export batches (keyset on startedAt, id; optional spot and organization regions) and
 *          persists audit rows (organization audits inside the tenant scope, RLS).
 */
import { spotRegionWhere } from './sessionScope';
import type { ExportCursor, ExportRow, IExportAudit, IExportFilter, IExportRepository } from '../../domain/interfaces/IExportRepository';
import type { PrismaClient } from '../../generated/prisma/client';
import { withTenant } from '../database/tenantScope';

const BATCH_SIZE = 1000;

export class PgExportRepository implements IExportRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async batch(filter: IExportFilter, after?: ExportCursor): Promise<ExportRow[]> {
    return this.prisma.surfSession.findMany({
      where: {
        startedAt: { gte: filter.from, lt: filter.to },
        ...(filter.spotId ? { spotId: filter.spotId } : {}),
        ...(filter.regions === null ? {} : { spot: spotRegionWhere(filter.regions) }),
        ...(after ? { OR: [{ startedAt: { gt: after.startedAt } }, { startedAt: after.startedAt, id: { gt: after.id } }] } : {}),
      },
      orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
      take: BATCH_SIZE,
      select: { id: true, userId: true, startedAt: true, endedAt: true, durationMinutes: true, swimmersCount: true,
        watermenCount: true, fishingBoatsCount: true, leisureBoatsCount: true, sailingBoatsCount: true,
        productsUsed: true, pollutionLevel: true, pollutionTypes: true, reviewStatus: true,
        spot: { select: { name: true, city: true, countryCode: true, adminAreaCode: true, lat: true, lng: true } } },
    });
  }

  async audit(entry: IExportAudit): Promise<void> {
    const data = {
      userId: entry.userId,
      organizationId: entry.organizationId,
      format: entry.format,
      filters: { from: entry.filter.from.toISOString(), to: entry.filter.to.toISOString(), ...(entry.filter.spotId ? { spotId: entry.filter.spotId } : {}) },
      rowCount: entry.rowCount,
    };
    if (entry.organizationId === null) {
      await this.prisma.exportAudit.create({ data });
      return;
    }
    await withTenant(this.prisma, entry.organizationId, (tx) => tx.exportAudit.create({ data }));
  }
}
