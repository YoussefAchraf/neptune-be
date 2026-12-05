/**
 * TEST HELPER  In-memory IAccountDataRepository (task 013) over the other in-memory stores: the export reads the
 * user's health check-ins and membership; the purge removes them and the user, handing the admin role to the
 * oldest other member when the user was the last admin. Sessions live in the health store's stubs: they stay,
 * with no user (like SET NULL).
 */
import type { InMemoryHealthStore } from './inMemoryHealthStore';
import type { InMemoryOrganizationStore } from './inMemoryOrganizationStore';
import type { InMemoryUserStore } from './inMemoryUserStore';
import type { IAccountData, IAccountDataRepository, PurgeOutcome } from '../../src/domain/interfaces/IAccountDataRepository';

export class InMemoryAccountDataStore implements IAccountDataRepository {
  constructor(private readonly users: InMemoryUserStore, private readonly health: InMemoryHealthStore, private readonly organizations: InMemoryOrganizationStore) {}

  async exportFor(userId: string): Promise<IAccountData> {
    const member = this.organizations.members.find((row) => row.userId === userId);
    const organization = member && this.organizations.organizations.find((row) => row.id === member.organizationId);
    return {
      surfSessions: [],
      healthFollowUps: [...this.health.followUps.values()]
        .filter((followUp) => followUp.props.userId === userId)
        .map((followUp) => ({ surfSessionId: followUp.props.surfSessionId, symptoms: [...followUp.props.symptoms], reportedAt: followUp.props.reportedAt })),
      membership: member && organization ? { organization: { name: organization.name, slug: organization.slug }, orgRole: member.orgRole, joinedAt: member.createdAt } : null,
      spotSubmissions: [],
    };
  }

  async listDueForPurge(requestedBefore: Date, limit: number): Promise<string[]> {
    return this.users.all()
      .filter((user) => user.deletionRequestedAt !== null && user.deletionRequestedAt <= requestedBefore)
      .sort((a, b) => (a.deletionRequestedAt?.getTime() ?? 0) - (b.deletionRequestedAt?.getTime() ?? 0))
      .slice(0, limit)
      .map((user) => user.id);
  }

  async purge(userId: string, requestedBefore: Date): Promise<PurgeOutcome> {
    const user = await this.users.findById(userId);
    if (!user?.deletionRequestedAt || user.deletionRequestedAt > requestedBefore) return 'missing';
    for (const [key, followUp] of this.health.followUps) if (followUp.props.userId === userId) this.health.followUps.delete(key);
    const index = this.organizations.members.findIndex((row) => row.userId === userId);
    const member = this.organizations.members[index];
    if (member) {
      this.organizations.members.splice(index, 1);
      const others = this.organizations.members.filter((row) => row.organizationId === member.organizationId);
      const successor = [...others].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
      if (member.orgRole === 'admin' && !others.some((row) => row.orgRole === 'admin') && successor) successor.orgRole = 'admin';
    }
    for (const session of this.health.sessions) if (session.userId === userId) session.userId = null;
    this.users.remove(userId);
    return 'purged';
  }
}
