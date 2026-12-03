/**
 * LAYER    infrastructure/repositories
 * ROLE     Reads verified spots with bounded and deterministic results.
 */
import type { Spot } from '../../domain/entities/Spot';
import type { ISpotReadRepository, SpotFilter } from '../../domain/interfaces/ISpotReadRepository';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';

export class PgSpotReadRepository implements ISpotReadRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listVerified(filter: SpotFilter, limit: number): Promise<Spot[]> {
    let match: Prisma.SpotWhereInput;
    if ('bounds' in filter) {
      const { minLat, minLng, maxLat, maxLng } = filter.bounds;
      match = { lat: { gte: minLat, lte: maxLat }, lng: { gte: minLng, lte: maxLng } };
    } else {
      const term = filter.query.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
      const contains = { contains: term, mode: 'insensitive' as const };
      match = { OR: [{ name: contains }, { city: contains }] };
    }
    return this.prisma.spot.findMany({
      where: { ...match, status: 'verified' },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: limit,
    });
  }

  async findVerifiedById(id: string): Promise<Spot | null> {
    return this.prisma.spot.findUnique({ where: { id, status: 'verified' } });
  }
}
