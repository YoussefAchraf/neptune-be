/**
 * LAYER    infrastructure/repositories
 * ROLE     Implements IDailyJobsRepository with Prisma (task 009). The reminder candidate query uses the partial
 *          index surf_sessions_reminder_idx (ended_at WHERE health_reminder_sent_at IS NULL).
 * RULES    markRemindersSent only touches rows still unmarked, so two concurrent runs cannot both count a row.
 */
import type { IDailyJobsRepository, IReminderCandidate } from '../../domain/interfaces/IDailyJobsRepository';
import type { PrismaClient } from '../../generated/prisma/client';

export class PgDailyJobsRepository implements IDailyJobsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listReminderCandidates(endedFrom: Date, endedTo: Date, limit: number): Promise<IReminderCandidate[]> {
    const rows = await this.prisma.surfSession.findMany({
      where: {
        endedAt: { gte: endedFrom, lte: endedTo },
        healthReminderSentAt: null,
        healthFollowUp: { is: null },
        user: { is: { healthConsentAt: { not: null }, status: 'active', deletionRequestedAt: null } },
      },
      orderBy: [{ endedAt: 'asc' }, { id: 'asc' }],
      take: limit,
      select: { id: true, userId: true, spot: { select: { name: true } }, user: { select: { email: true, displayName: true } } },
    });
    return rows.flatMap((row) => (row.userId && row.user
      ? [{ surfSessionId: row.id, userId: row.userId, email: row.user.email, displayName: row.user.displayName, spotName: row.spot.name }]
      : []));
  }

  async markRemindersSent(surfSessionIds: string[], now: Date): Promise<number> {
    if (surfSessionIds.length === 0) return 0;
    const result = await this.prisma.surfSession.updateMany({ where: { id: { in: surfSessionIds }, healthReminderSentAt: null }, data: { healthReminderSentAt: now } });
    return result.count;
  }

  async deleteExpiredTokens(now: Date): Promise<{ refreshTokens: number; emailTokens: number }> {
    const [refreshTokens, emailTokens] = await this.prisma.$transaction([
      this.prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: now } } }),
      this.prisma.emailToken.deleteMany({ where: { expiresAt: { lt: now } } }),
    ]);
    return { refreshTokens: refreshTokens.count, emailTokens: emailTokens.count };
  }
}
