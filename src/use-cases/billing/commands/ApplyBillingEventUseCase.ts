/**
 * LAYER    use-cases/billing/commands
 * ROLE     Mirrors a verified billing event on the organization (task 012): checkout completed -> customer,
 *          subscription, plan, active; subscription created / updated -> status (+ plan when its price is
 *          known); deleted -> canceled, no subscription; payment failed -> past_due. Called by the webhook and by
 *          the fake checkout.
 * RULES    Idempotent: the repository records the event id in the same transaction (replay -> skipped). An event
 *          whose organization cannot be found is recorded and logged, never an error (Stripe would retry it
 *          forever). ngo_free is never changed by a payment event.
 */
import type { IBillingEvent } from '../../../domain/interfaces/IBillingGateway';
import type { IBillingPatch, IBillingRepository, IOrganizationBilling } from '../../../domain/interfaces/IBillingRepository';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { ILogger } from '../../../domain/interfaces/ILogger';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type BillingEventOutcome = 'applied' | 'duplicate' | 'ignored';

export class ApplyBillingEventUseCase {
  constructor(private readonly billing: IBillingRepository, private readonly clock: IClock, private readonly logger: ILogger) {}

  async execute(event: IBillingEvent): Promise<BillingEventOutcome> {
    const target = event.type === 'ignored' ? null : await this.resolveOrganization(event);
    const organizationId = target?.organizationId ?? null;
    const patch = target && target.plan !== 'ngo_free' ? this.patchFor(event) : {};
    const applied = await this.billing.applyEvent({ id: event.id, type: event.providerType }, organizationId, patch, this.clock.now());
    if (!applied) {
      this.logger.info('billing.event_duplicate', { eventId: event.id, type: event.providerType });
      return 'duplicate';
    }
    if (!organizationId) {
      if (event.type !== 'ignored') this.logger.warn('billing.event_unmatched', { eventId: event.id, type: event.providerType });
      return 'ignored';
    }
    this.logger.info('billing.event_applied', { eventId: event.id, type: event.providerType, organizationId, status: patch.subscriptionStatus ?? null, plan: patch.plan ?? null });
    return 'applied';
  }

  private async resolveOrganization(event: IBillingEvent): Promise<IOrganizationBilling | null> {
    const byId = event.organizationId && UUID.test(event.organizationId) ? await this.billing.getBilling(event.organizationId) : null;
    if (byId) return byId;
    return event.customerId ? this.billing.findBillingByCustomer(event.customerId) : null;
  }

  private patchFor(event: IBillingEvent): IBillingPatch {
    switch (event.type) {
      case 'checkout_completed':
        return {
          subscriptionStatus: 'active',
          ...(event.plan ? { plan: event.plan } : {}),
          ...(event.customerId ? { customerId: event.customerId } : {}),
          ...(event.subscriptionId ? { subscriptionId: event.subscriptionId } : {}),
        };
      case 'subscription_changed':
        return {
          ...(event.status ? { subscriptionStatus: event.status } : {}),
          ...(event.plan ? { plan: event.plan } : {}),
          ...(event.customerId ? { customerId: event.customerId } : {}),
          ...(event.subscriptionId ? { subscriptionId: event.subscriptionId } : {}),
        };
      case 'subscription_deleted':
        return { subscriptionStatus: 'canceled', subscriptionId: null };
      case 'payment_failed':
        return { subscriptionStatus: 'past_due' };
      case 'ignored':
        return {};
    }
  }
}
