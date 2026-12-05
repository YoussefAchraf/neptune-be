/**
 * LAYER    infrastructure/repositories (ADAPTER)
 * ROLE     IBillingRepository on Postgres (task 012): organizations billing columns + stripe_events.
 * RULES    applyEvent inserts the event first inside the transaction; a duplicate id (P2002) rolls back and
 *          returns false, so a replayed or concurrent delivery never applies twice.
 */
import type { OrganizationPlan } from '../../domain/constants/organizations';
import type { IBillingPatch, IBillingRepository, IOrganizationBilling } from '../../domain/interfaces/IBillingRepository';
import type { PrismaClient } from '../../generated/prisma/client';

const BILLING_COLUMNS = { id: true, plan: true, stripeCustomerId: true, stripeSubscriptionId: true } as const;

function toBilling(row: { id: string; plan: OrganizationPlan; stripeCustomerId: string | null; stripeSubscriptionId: string | null } | null): IOrganizationBilling | null {
  return row ? { organizationId: row.id, plan: row.plan, customerId: row.stripeCustomerId, subscriptionId: row.stripeSubscriptionId } : null;
}

export class PgBillingRepository implements IBillingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getBilling(organizationId: string): Promise<IOrganizationBilling | null> {
    return toBilling(await this.prisma.organization.findUnique({ where: { id: organizationId }, select: BILLING_COLUMNS }));
  }

  async findBillingByCustomer(customerId: string): Promise<IOrganizationBilling | null> {
    return toBilling(await this.prisma.organization.findUnique({ where: { stripeCustomerId: customerId }, select: BILLING_COLUMNS }));
  }

  async applyEvent(event: { id: string; type: string }, organizationId: string | null, patch: IBillingPatch, now: Date): Promise<boolean> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.stripeEvent.create({ data: { eventId: event.id, type: event.type, processedAt: now } });
        if (!organizationId) return;
        await tx.organization.updateMany({
          where: { id: organizationId },
          data: {
            ...(patch.plan ? { plan: patch.plan } : {}),
            ...(patch.subscriptionStatus ? { subscriptionStatus: patch.subscriptionStatus } : {}),
            ...(patch.customerId ? { stripeCustomerId: patch.customerId } : {}),
            ...(patch.subscriptionId !== undefined ? { stripeSubscriptionId: patch.subscriptionId } : {}),
          },
        });
      });
      return true;
    } catch (error) {
      if ((error as { code?: unknown }).code === 'P2002') return false;
      throw error;
    }
  }
}
