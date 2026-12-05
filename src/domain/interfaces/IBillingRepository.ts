/**
 * LAYER    domain/interfaces (PORT)
 * ROLE     Billing state of organizations (task 012): provider ids and the mirrored plan / status, plus the
 *          processed-event log that makes webhooks idempotent. Implemented by PgBillingRepository.ts.
 * RULES    System paths: the organizations table carries no tenant data under RLS; callers check access.
 */
import type { OrganizationPlan, SubscriptionStatus } from '../constants/organizations';

export interface IOrganizationBilling {
  organizationId: string;
  plan: OrganizationPlan;
  customerId: string | null;
  subscriptionId: string | null;
}

export interface IBillingPatch {
  plan?: OrganizationPlan;
  subscriptionStatus?: SubscriptionStatus;
  customerId?: string;
  subscriptionId?: string | null;
}

export interface IBillingRepository {
  getBilling(organizationId: string): Promise<IOrganizationBilling | null>;
  findBillingByCustomer(customerId: string): Promise<IOrganizationBilling | null>;
  /**
   * Records the event and applies the patch in ONE transaction. False (nothing applied) when the event id was
   * already processed. organizationId null = record only (event for an unknown customer).
   */
  applyEvent(event: { id: string; type: string }, organizationId: string | null, patch: IBillingPatch, now: Date): Promise<boolean>;
}
