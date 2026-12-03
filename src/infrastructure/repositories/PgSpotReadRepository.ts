/**
 * LAYER    infrastructure/repositories
 * ROLE     Reads verified spots with bounded and deterministic results.
 */
import type { Spot } from '../../domain/entities/Spot';
import type { ISpotReadRepository, SpotFilter } from '../../domain/interfaces/ISpotReadRepository';
import type { PrismaClient } from '../../generated/prisma/client';

export class PgSpotReadRepository implements ISpotReadRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listVerified(filter: SpotFilter, limit: number): Promise<Spot[]> {
    if ('query' in filter) {
      return this.prisma.$queryRaw<Spot[]>`
        SELECT id, name, city, country_code AS "countryCode", admin_area_code AS "adminAreaCode",
               lat, lng, timezone, seabed, break_type AS "breakType", status,
               submitted_by AS "submittedBy", verified_by AS "verifiedBy",
               created_at AS "createdAt", updated_at AS "updatedAt"
        FROM spots
        WHERE status = 'verified'
          AND (starts_with(lower(unaccent(name)), lower(unaccent(${filter.query})))
            OR starts_with(lower(unaccent(city)), lower(unaccent(${filter.query}))))
        ORDER BY name, id
        LIMIT ${limit}
      `;
    }
    const { minLat, minLng, maxLat, maxLng } = filter.bounds;
    return this.prisma.spot.findMany({
      where: { status: 'verified', lat: { gte: minLat, lte: maxLat }, lng: { gte: minLng, lte: maxLng } },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: limit,
    });
  }

  async findVerifiedById(id: string): Promise<Spot | null> {
    return this.prisma.spot.findUnique({ where: { id, status: 'verified' } });
  }
}
