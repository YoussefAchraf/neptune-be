/**
 * LAYER    infrastructure/repositories
 * ROLE     Implements IOrganizationRepository with Prisma (task 010). Tenant methods run inside withTenant()
 *          (RLS scoped to the organization); system methods inside withRlsBypass() - see tenantScope.ts.
 * RULES    The organizations table itself is not tenant-owned (slug lookup must work before the tenant is
 *          known). Lists are bounded. Invite tokens are stored as SHA-256 hashes only.
 */
import type { OrgRole } from '../../domain/constants/roles';
import type {
  IMembershipView,
  IOrganization,
  IOrganizationInvite,
  IOrganizationMember,
  IOrganizationRegion,
  IOrganizationRepository,
  IOrganizationSummary,
} from '../../domain/interfaces/IOrganizationRepository';
import type { PrismaClient } from '../../generated/prisma/client';
import { withRlsBypass, withTenant } from '../database/tenantScope';

const ORGANIZATION_COLUMNS = { id: true, name: true, slug: true, plan: true, subscriptionStatus: true, createdAt: true } as const;
const REGION_COLUMNS = { countryCode: true, adminAreaCode: true } as const;
const MAX_MEMBERS = 200;
/** Prisma error code of a unique constraint violation. */
const UNIQUE_VIOLATION = 'P2002';

export class PgOrganizationRepository implements IOrganizationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(organization: IOrganization, regions: IOrganizationRegion[]): Promise<void> {
    await withRlsBypass(this.prisma, async (tx) => {
      await tx.organization.create({ data: { ...organization } });
      if (regions.length) await tx.organizationRegion.createMany({ data: regions.map((region) => ({ organizationId: organization.id, ...region })) });
    });
  }

  async findBySlug(slug: string): Promise<IOrganization | null> {
    return this.prisma.organization.findUnique({ where: { slug }, select: ORGANIZATION_COLUMNS });
  }

  async listSummaries(limit: number): Promise<IOrganizationSummary[]> {
    return withRlsBypass(this.prisma, async (tx) => {
      const now = new Date();
      const rows = await tx.organization.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: limit,
        select: {
          ...ORGANIZATION_COLUMNS,
          regions: { select: REGION_COLUMNS, orderBy: [{ countryCode: 'asc' }, { adminAreaCode: 'asc' }] },
          _count: { select: { members: true, invites: { where: { acceptedAt: null, expiresAt: { gt: now } } } } },
        },
      });
      return rows.map(({ _count, ...row }) => ({ ...row, membersCount: _count.members, pendingInvitesCount: _count.invites }));
    });
  }

  async findMembershipOf(userId: string): Promise<IMembershipView | null> {
    const row = await withRlsBypass(this.prisma, (tx) =>
      tx.organizationMember.findUnique({ where: { userId }, select: { orgRole: true, organization: { select: { id: true, slug: true, name: true } } } }),
    );
    return row ? { ...row.organization, orgRole: row.orgRole } : null;
  }

  async findInviteByTokenHash(tokenHash: string): Promise<IOrganizationInvite | null> {
    return withRlsBypass(this.prisma, (tx) => tx.organizationInvite.findUnique({ where: { tokenHash } }));
  }

  async acceptInvite(inviteId: string, member: { organizationId: string; userId: string; orgRole: OrgRole }, now: Date): Promise<boolean> {
    try {
      return await withRlsBypass(this.prisma, async (tx) => {
        const claimed = await tx.organizationInvite.updateMany({ where: { id: inviteId, acceptedAt: null }, data: { acceptedAt: now } });
        if (claimed.count === 0) return false;
        await tx.organizationMember.create({ data: member }); // unique user_id: a second organization throws P2002 -> rollback
        return true;
      });
    } catch (error) {
      if ((error as { code?: unknown }).code === UNIQUE_VIOLATION) return false;
      throw error;
    }
  }

  async getRegions(organizationId: string): Promise<IOrganizationRegion[]> {
    return withTenant(this.prisma, organizationId, (tx) =>
      tx.organizationRegion.findMany({ where: { organizationId }, select: REGION_COLUMNS, orderBy: [{ countryCode: 'asc' }, { adminAreaCode: 'asc' }] }),
    );
  }

  async replaceRegions(organizationId: string, regions: IOrganizationRegion[]): Promise<void> {
    await withTenant(this.prisma, organizationId, async (tx) => {
      await tx.organizationRegion.deleteMany({ where: { organizationId } });
      if (regions.length) await tx.organizationRegion.createMany({ data: regions.map((region) => ({ organizationId, ...region })) });
    });
  }

  async listMembers(organizationId: string): Promise<IOrganizationMember[]> {
    const rows = await withTenant(this.prisma, organizationId, (tx) =>
      tx.organizationMember.findMany({
        where: { organizationId },
        orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
        take: MAX_MEMBERS,
        select: { userId: true, orgRole: true, createdAt: true, user: { select: { displayName: true, email: true } } },
      }),
    );
    return rows.map(({ user, ...row }) => ({ ...row, ...user }));
  }

  async findMember(organizationId: string, userId: string): Promise<IOrganizationMember | null> {
    const row = await withTenant(this.prisma, organizationId, (tx) =>
      tx.organizationMember.findFirst({
        where: { organizationId, userId },
        select: { userId: true, orgRole: true, createdAt: true, user: { select: { displayName: true, email: true } } },
      }),
    );
    return row ? { userId: row.userId, orgRole: row.orgRole, createdAt: row.createdAt, ...row.user } : null;
  }

  async countSeats(organizationId: string, now: Date): Promise<{ members: number; pendingInvites: number; admins: number }> {
    return withTenant(this.prisma, organizationId, async (tx) => {
      const [members, admins, pendingInvites] = await Promise.all([
        tx.organizationMember.count({ where: { organizationId } }),
        tx.organizationMember.count({ where: { organizationId, orgRole: 'admin' } }),
        tx.organizationInvite.count({ where: { organizationId, acceptedAt: null, expiresAt: { gt: now } } }),
      ]);
      return { members, pendingInvites, admins };
    });
  }

  async updateMemberRole(organizationId: string, userId: string, orgRole: OrgRole): Promise<void> {
    await withTenant(this.prisma, organizationId, (tx) => tx.organizationMember.updateMany({ where: { organizationId, userId }, data: { orgRole } }));
  }

  async removeMember(organizationId: string, userId: string): Promise<void> {
    await withTenant(this.prisma, organizationId, (tx) => tx.organizationMember.deleteMany({ where: { organizationId, userId } }));
  }

  async listPendingInvites(organizationId: string, now: Date): Promise<IOrganizationInvite[]> {
    return withTenant(this.prisma, organizationId, (tx) =>
      tx.organizationInvite.findMany({
        where: { organizationId, acceptedAt: null, expiresAt: { gt: now } },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: MAX_MEMBERS,
      }),
    );
  }

  async saveInvite(invite: IOrganizationInvite): Promise<void> {
    await withTenant(this.prisma, invite.organizationId, async (tx) => {
      // Pending (even expired) invites for this address are replaced: the partial unique index allows one.
      await tx.organizationInvite.deleteMany({ where: { organizationId: invite.organizationId, email: invite.email, acceptedAt: null } });
      await tx.organizationInvite.create({ data: { ...invite } });
    });
  }

  async deleteInvite(organizationId: string, inviteId: string): Promise<boolean> {
    const result = await withTenant(this.prisma, organizationId, (tx) =>
      tx.organizationInvite.deleteMany({ where: { id: inviteId, organizationId, acceptedAt: null } }),
    );
    return result.count > 0;
  }
}

