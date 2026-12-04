/**
 * LAYER    infrastructure/repositories (ADAPTER)
 * ROLE     IAccountDataRepository on Postgres (task 013): the GDPR export read and the erasure purge.
 * RULES    System paths (RLS bypass) - the caller is the user themself (export) or the daily job (purge). The
 *          purge is one transaction per user, so a failure leaves the user intact for the next run.
 */
import type { IAccountData, IAccountDataRepository, PurgeOutcome } from '../../domain/interfaces/IAccountDataRepository';
import type { PrismaClient } from '../../generated/prisma/client';
import { withRlsBypass } from '../database/tenantScope';

const MAX_EXPORT_SESSIONS = 10_000;

export class PgAccountDataRepository implements IAccountDataRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async exportFor(userId: string): Promise<IAccountData> {
    const [sessions, followUps, member, spots] = await Promise.all([
      this.prisma.surfSession.findMany({
        where: { userId },
        orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
        take: MAX_EXPORT_SESSIONS,
        include: {
          spot: { select: { id: true, name: true, city: true } },
          photos: { select: { id: true, mimeType: true, width: true, height: true, bytes: true, createdAt: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
        },
      }),
      this.prisma.healthFollowUp.findMany({ where: { userId }, orderBy: { reportedAt: 'asc' }, select: { surfSessionId: true, symptoms: true, reportedAt: true } }),
      withRlsBypass(this.prisma, (tx) => tx.organizationMember.findUnique({ where: { userId }, include: { organization: { select: { name: true, slug: true } } } })),
      this.prisma.spot.findMany({ where: { submittedBy: userId }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, createdAt: true } }),
    ]);
    return {
      surfSessions: sessions.map((row) => ({
        id: row.id,
        spot: row.spot,
        startedAt: row.startedAt,
        endedAt: row.endedAt,
        durationMinutes: row.durationMinutes,
        crowd: { swimmers: row.swimmersCount, watermen: row.watermenCount, fishingBoats: row.fishingBoatsCount, leisureBoats: row.leisureBoatsCount, sailingBoats: row.sailingBoatsCount },
        productsUsed: row.productsUsed,
        productsOther: row.productsOther,
        pollutionLevel: row.pollutionLevel,
        pollutionTypes: row.pollutionTypes,
        notes: row.notes,
        forecastAtSession: row.forecastAtSession,
        reviewStatus: row.reviewStatus,
        photos: row.photos,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })),
      healthFollowUps: followUps,
      membership: member ? { organization: member.organization, orgRole: member.orgRole, joinedAt: member.createdAt } : null,
      spotSubmissions: spots,
    };
  }

  async listDueForPurge(requestedBefore: Date, limit: number): Promise<string[]> {
    const rows = await this.prisma.user.findMany({
      where: { deletionRequestedAt: { lte: requestedBefore } },
      orderBy: [{ deletionRequestedAt: 'asc' }, { id: 'asc' }],
      take: limit,
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  async purge(userId: string, requestedBefore: Date): Promise<PurgeOutcome> {
    return withRlsBypass(this.prisma, async (tx) => {
      const user = await tx.user.findFirst({ where: { id: userId, deletionRequestedAt: { lte: requestedBefore } }, select: { id: true } });
      if (!user) return 'missing';
      await tx.healthFollowUp.deleteMany({ where: { userId } });
      // Photos may show people or places tied to the user: erased, while the anonymized observations stay (ADR 0010).
      await tx.sessionPhoto.deleteMany({ where: { surfSession: { userId } } });
      const member = await tx.organizationMember.findUnique({ where: { userId } });
      if (member) {
        await tx.organizationMember.delete({ where: { userId } });
        if (member.orgRole === 'admin') {
          const admins = await tx.organizationMember.count({ where: { organizationId: member.organizationId, orgRole: 'admin' } });
          const successor = admins === 0
            ? await tx.organizationMember.findFirst({ where: { organizationId: member.organizationId }, orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }] })
            : null;
          if (successor) await tx.organizationMember.update({ where: { userId: successor.userId }, data: { orgRole: 'admin' } });
        }
      }
      await tx.user.delete({ where: { id: userId } });
      return 'purged';
    });
  }
}
