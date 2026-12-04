/**
 * LAYER    infrastructure/repositories
 * ROLE     Moderation storage (task 014): moderator regions, spot submissions and the two review queues
 *          (keyset on createdAt, id - oldest first, so the queue is worked in arrival order).
 * RULES    Region filters reuse the organization rule (sessionScope.ts, `*` = whole country). Session reads
 *          select no user column. Decisions are conditional updates (updateMany on the expected status).
 */
import { spotRegionWhere } from './sessionScope';
import type { Spot } from '../../domain/entities/Spot';
import type { ReviewStatus } from '../../domain/entities/SurfSession';
import type {
  IModerationCursor,
  IModerationRepository,
  IModerator,
  IModeratorRegion,
  IReviewedSession,
  ModerationScope,
  SessionDecision,
  SpotDecision,
} from '../../domain/interfaces/IModerationRepository';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';

const SESSION_SELECT = {
  id: true, startedAt: true, endedAt: true, createdAt: true, pollutionLevel: true, pollutionTypes: true, notes: true, reviewStatus: true,
  spot: { select: { id: true, name: true, city: true, countryCode: true, adminAreaCode: true } },
  photos: { select: { id: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.SurfSessionSelect;

type SessionRow = Prisma.SurfSessionGetPayload<{ select: typeof SESSION_SELECT }>;
const toReviewed = ({ photos, ...row }: SessionRow): IReviewedSession => ({ ...row, photoIds: photos.map((photo) => photo.id) });

function after(cursor?: IModerationCursor): Prisma.SpotWhereInput & Prisma.SurfSessionWhereInput {
  return cursor ? { OR: [{ createdAt: { gt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { gt: cursor.id } }] } : {};
}

export class PgModerationRepository implements IModerationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async regionsOf(userId: string): Promise<IModeratorRegion[]> {
    return this.prisma.moderatorRegion.findMany({
      where: { userId },
      select: { countryCode: true, adminAreaCode: true },
      orderBy: [{ countryCode: 'asc' }, { adminAreaCode: 'asc' }],
    });
  }

  async replaceRegions(userId: string, regions: readonly IModeratorRegion[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.moderatorRegion.deleteMany({ where: { userId } }),
      this.prisma.moderatorRegion.createMany({ data: regions.map((region) => ({ userId, ...region })) }),
    ]);
  }

  async listModerators(): Promise<IModerator[]> {
    const users = await this.prisma.user.findMany({
      where: { platformRole: 'moderator' },
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
      take: 500,
      select: { id: true, email: true, displayName: true, moderatorRegions: { select: { countryCode: true, adminAreaCode: true }, orderBy: [{ countryCode: 'asc' }, { adminAreaCode: 'asc' }] } },
    });
    return users.map((user) => ({ userId: user.id, email: user.email, displayName: user.displayName, regions: user.moderatorRegions }));
  }

  async createSpot(spot: Spot): Promise<'created' | 'duplicate'> {
    try {
      await this.prisma.spot.create({ data: spot });
      return 'created';
    } catch (error) {
      if ((error as { code?: unknown }).code === 'P2002') return 'duplicate';
      throw error;
    }
  }

  async listSubmittedBy(userId: string, limit: number): Promise<Spot[]> {
    return this.prisma.spot.findMany({ where: { submittedBy: userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit });
  }

  async listSpots(status: Spot['status'], scope: ModerationScope, limit: number, cursor?: IModerationCursor): Promise<Spot[]> {
    return this.prisma.spot.findMany({
      where: { AND: [{ status }, spotRegionWhere(scope), after(cursor)] },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
  }

  async findSpot(id: string, scope: ModerationScope): Promise<Spot | null> {
    return this.prisma.spot.findFirst({ where: { AND: [{ id }, spotRegionWhere(scope)] } });
  }

  async decideSpot(id: string, decision: SpotDecision, moderatorId: string, now: Date): Promise<boolean> {
    const { count } = await this.prisma.spot.updateMany({ where: { id, status: 'pending' }, data: { status: decision, verifiedBy: moderatorId, updatedAt: now } });
    return count === 1;
  }

  async listSessions(status: ReviewStatus, scope: ModerationScope, limit: number, cursor?: IModerationCursor): Promise<IReviewedSession[]> {
    return this.prisma.surfSession.findMany({
      where: { AND: [{ reviewStatus: status }, { spot: spotRegionWhere(scope) }, after(cursor)] },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
      select: SESSION_SELECT,
    }).then((rows) => rows.map(toReviewed));
  }

  async findSession(id: string, scope: ModerationScope): Promise<IReviewedSession | null> {
    const row = await this.prisma.surfSession.findFirst({ where: { id, spot: spotRegionWhere(scope) }, select: SESSION_SELECT });
    return row ? toReviewed(row) : null;
  }

  async reviewSession(id: string, decision: SessionDecision): Promise<boolean> {
    const { count } = await this.prisma.surfSession.updateMany({ where: { id, reviewStatus: 'unreviewed' }, data: { reviewStatus: decision } });
    return count === 1;
  }
}
