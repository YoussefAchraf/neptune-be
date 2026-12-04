/**
 * TEST HELPER  In-memory IBillingRepository (task 012) over the InMemoryOrganizationStore's organizations: the
 * patch replaces the organization object (IOrganization is readonly), provider ids live in a side map, and the
 * processed-event set mirrors the stripe_events primary key.
 */
import type { InMemoryOrganizationStore } from './inMemoryOrganizationStore';
import type { IBillingPatch, IBillingRepository, IOrganizationBilling } from '../../src/domain/interfaces/IBillingRepository';

export class InMemoryBillingStore implements IBillingRepository {
  readonly processed = new Set<string>();
  readonly accounts = new Map<string, { customerId: string | null; subscriptionId: string | null }>();

  constructor(private readonly organizations: InMemoryOrganizationStore) {}

  async getBilling(organizationId: string): Promise<IOrganizationBilling | null> {
    const organization = this.organizations.organizations.find((row) => row.id === organizationId);
    if (!organization) return null;
    const account = this.accounts.get(organizationId) ?? { customerId: null, subscriptionId: null };
    return { organizationId, plan: organization.plan, ...account };
  }

  async findBillingByCustomer(customerId: string): Promise<IOrganizationBilling | null> {
    const entry = [...this.accounts.entries()].find(([, account]) => account.customerId === customerId);
    return entry ? this.getBilling(entry[0]) : null;
  }

  async applyEvent(event: { id: string; type: string }, organizationId: string | null, patch: IBillingPatch): Promise<boolean> {
    if (this.processed.has(event.id)) return false;
    this.processed.add(event.id);
    if (!organizationId) return true;
    const index = this.organizations.organizations.findIndex((row) => row.id === organizationId);
    const current = this.organizations.organizations[index];
    if (!current) return true;
    this.organizations.organizations[index] = { ...current, ...(patch.plan ? { plan: patch.plan } : {}), ...(patch.subscriptionStatus ? { subscriptionStatus: patch.subscriptionStatus } : {}) };
    const account = this.accounts.get(organizationId) ?? { customerId: null, subscriptionId: null };
    this.accounts.set(organizationId, {
      customerId: patch.customerId ?? account.customerId,
      subscriptionId: patch.subscriptionId !== undefined ? patch.subscriptionId : account.subscriptionId,
    });
    return true;
  }
}
