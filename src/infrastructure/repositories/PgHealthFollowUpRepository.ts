/**
 * LAYER    infrastructure/repositories
 * ROLE     Implements IHealthFollowUpRepository with Prisma (table health_follow_ups, task 009).
 * RULES    Every query filters by user id. upsert keys on the unique surf_session_id (one report per session).
 */
import { HealthFollowUp } from '../../domain/entities/HealthFollowUp';
import type { IHealthFollowUpRepository, IOwnedSessionTimes, IPendingFollowUp } from '../../domain/interfaces/IHealthFollowUpRepository';
import type { PrismaClient } from '../../generated/prisma/client';

export class PgHealthFollowUpRepository implements IHealthFollowUpRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listPending(userId: string, endedFrom: Date, endedTo: Date, limit: number): Promise<IPendingFollowUp[]> {
    const rows = await this.prisma.surfSession.findMany({
      where: { userId, endedAt: { gte: endedFrom, lte: endedTo }, healthFollowUp: { is: null } },
      orderBy: [{ endedAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: { id: true, spotId: true, startedAt: true, endedAt: true, spot: { select: { name: true } } },
    });
    return rows.map((row) => ({ surfSessionId: row.id, spotId: row.spotId, spotName: row.spot.name, startedAt: row.startedAt, endedAt: row.endedAt }));
  }

  async findOwnedSession(userId: string, surfSessionId: string): Promise<IOwnedSessionTimes | null> {
    return this.prisma.surfSession.findFirst({ where: { id: surfSessionId, userId }, select: { id: true, endedAt: true } });
  }

  async upsert(followUp: HealthFollowUp): Promise<HealthFollowUp> {
    const { id, surfSessionId, userId, symptoms, reportedAt } = followUp.props;
    const row = await this.prisma.healthFollowUp.upsert({
      where: { surfSessionId },
      create: { id, surfSessionId, userId, symptoms, reportedAt },
      update: { symptoms, reportedAt },
    });
    return HealthFollowUp.fromPersistence(row);
  }

  async deleteAllForUser(userId: string): Promise<number> {
    return (await this.prisma.healthFollowUp.deleteMany({ where: { userId } })).count;
  }
}
