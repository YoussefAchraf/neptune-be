/**
 * TEST HELPER  In-memory IOrganizationRepository (task 010) over plain arrays. Member names and emails come from
 * the InMemoryUserStore, like the Pg join. No RLS here: tenant isolation is proved in the integration test, the
 * 404 rules in the e2e test.
 */
import type { InMemoryUserStore } from './inMemoryUserStore';
import type { OrgRole } from '../../src/domain/constants/roles';
import type {
  IMembershipView,
  IOrganization,
  IOrganizationInvite,
  IOrganizationMember,
  IOrganizationRegion,
  IOrganizationRepository,
  IOrganizationSummary,
} from '../../src/domain/interfaces/IOrganizationRepository';

interface IMemberRow {
  organizationId: string;
  userId: string;
  orgRole: OrgRole;
  createdAt: Date;
}

export class InMemoryOrganizationStore implements IOrganizationRepository {
  readonly organizations: IOrganization[] = [];
  readonly regions = new Map<string, IOrganizationRegion[]>();
  readonly members: IMemberRow[] = [];
  invites: IOrganizationInvite[] = [];

  constructor(private readonly users: InMemoryUserStore) {}

  /** Arrange helper: add a membership directly. */
  addMember(organizationId: string, userId: string, orgRole: OrgRole, createdAt = new Date('2026-01-01T00:00:00Z')): void {
    this.members.push({ organizationId, userId, orgRole, createdAt });
  }

  async create(organization: IOrganization, regions: IOrganizationRegion[]): Promise<void> {
    this.organizations.push(organization);
    this.regions.set(organization.id, [...regions]);
  }

  async findBySlug(slug: string): Promise<IOrganization | null> {
    return this.organizations.find((organization) => organization.slug === slug) ?? null;
  }

  async listSummaries(limit: number): Promise<IOrganizationSummary[]> {
    const now = new Date();
    return [...this.organizations]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map((organization) => ({
        ...organization,
        regions: this.regions.get(organization.id) ?? [],
        membersCount: this.members.filter((member) => member.organizationId === organization.id).length,
        pendingInvitesCount: this.pending(organization.id, now).length,
      }));
  }

  async findMembershipOf(userId: string): Promise<IMembershipView | null> {
    const member = this.members.find((row) => row.userId === userId);
    const organization = member && this.organizations.find((row) => row.id === member.organizationId);
    return member && organization ? { id: organization.id, slug: organization.slug, name: organization.name, orgRole: member.orgRole } : null;
  }

  async findInviteByTokenHash(tokenHash: string): Promise<IOrganizationInvite | null> {
    return this.invites.find((invite) => invite.tokenHash === tokenHash) ?? null;
  }

  async acceptInvite(inviteId: string, member: { organizationId: string; userId: string; orgRole: OrgRole }, now: Date): Promise<boolean> {
    const invite = this.invites.find((row) => row.id === inviteId && row.acceptedAt === null);
    if (!invite || this.members.some((row) => row.userId === member.userId)) return false;
    this.invites = this.invites.map((row) => (row.id === inviteId ? { ...row, acceptedAt: now } : row));
    this.addMember(member.organizationId, member.userId, member.orgRole, now);
    return true;
  }

  async getRegions(organizationId: string): Promise<IOrganizationRegion[]> {
    return this.regions.get(organizationId) ?? [];
  }

  async replaceRegions(organizationId: string, regions: IOrganizationRegion[]): Promise<void> {
    this.regions.set(organizationId, [...regions]);
  }

  async listMembers(organizationId: string): Promise<IOrganizationMember[]> {
    const rows = this.members.filter((member) => member.organizationId === organizationId);
    return Promise.all(rows.map((row) => this.view(row)));
  }

  async findMember(organizationId: string, userId: string): Promise<IOrganizationMember | null> {
    const row = this.members.find((member) => member.organizationId === organizationId && member.userId === userId);
    return row ? this.view(row) : null;
  }

  async countSeats(organizationId: string, now: Date): Promise<{ members: number; pendingInvites: number; admins: number }> {
    const rows = this.members.filter((member) => member.organizationId === organizationId);
    return { members: rows.length, admins: rows.filter((row) => row.orgRole === 'admin').length, pendingInvites: this.pending(organizationId, now).length };
  }

  async updateMemberRole(organizationId: string, userId: string, orgRole: OrgRole): Promise<void> {
    const row = this.members.find((member) => member.organizationId === organizationId && member.userId === userId);
    if (row) row.orgRole = orgRole;
  }

  async removeMember(organizationId: string, userId: string): Promise<void> {
    const index = this.members.findIndex((member) => member.organizationId === organizationId && member.userId === userId);
    if (index >= 0) this.members.splice(index, 1);
  }

  async listPendingInvites(organizationId: string, now: Date): Promise<IOrganizationInvite[]> {
    return this.pending(organizationId, now).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async saveInvite(invite: IOrganizationInvite): Promise<void> {
    this.invites = this.invites.filter((row) => !(row.organizationId === invite.organizationId && row.email === invite.email && row.acceptedAt === null));
    this.invites.push(invite);
  }

  async deleteInvite(organizationId: string, inviteId: string): Promise<boolean> {
    const before = this.invites.length;
    this.invites = this.invites.filter((row) => !(row.id === inviteId && row.organizationId === organizationId && row.acceptedAt === null));
    return this.invites.length < before;
  }

  private pending(organizationId: string, now: Date): IOrganizationInvite[] {
    return this.invites.filter((row) => row.organizationId === organizationId && row.acceptedAt === null && row.expiresAt > now);
  }

  private async view(row: IMemberRow): Promise<IOrganizationMember> {
    const user = await this.users.findById(row.userId);
    return { userId: row.userId, orgRole: row.orgRole, createdAt: row.createdAt, displayName: user?.displayName ?? '', email: user?.email ?? '' };
  }
}
