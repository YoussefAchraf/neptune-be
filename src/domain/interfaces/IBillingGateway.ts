/**
 * LAYER    domain/interfaces (PORT)
 * ROLE     Payment provider of organization subscriptions (task 012, contracts/openapi/billing.yaml): hosted
 *          checkout, customer portal and webhook verification. Implemented by
 *          infrastructure/services/StripeBillingGateway.ts (official SDK) and FakeBillingGateway.ts (no keys:
 *          local, clickable flow without payment).
 * RULES    Webhooks are translated into IBillingEvent here, so use cases never see a provider payload. Neptune
 *          stores no price: the adapter maps plans to the owner's price ids.
 */
import type { SubscriptionStatus } from '../constants/organizations';

export const PAID_PLANS = ['pro', 'enterprise'] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];

export type BillingEventType = 'checkout_completed' | 'subscription_changed' | 'subscription_deleted' | 'payment_failed' | 'ignored';

/** A provider event reduced to what Neptune mirrors on the organization. */
export interface IBillingEvent {
  id: string;
  /** Provider type, kept for the idempotency log. */
  providerType: string;
  type: BillingEventType;
  /** From checkout / subscription metadata; null when only the customer is known. */
  organizationId: string | null;
  customerId: string | null;
  subscriptionId: string | null;
  status: SubscriptionStatus | null;
  plan: PaidPlan | null;
}

export interface ICheckoutRequest {
  organizationId: string;
  plan: PaidPlan;
  /** Existing customer (a returning subscriber), else the provider creates one. */
  customerId: string | null;
  customerEmail: string;
  successUrl: string;
  cancelUrl: string;
}

export interface IBillingGateway {
  readonly mode: 'stripe' | 'fake';
  /** `completed` is set only by the fake gateway: the checkout is "paid" at once (local flow). */
  createCheckoutSession(request: ICheckoutRequest): Promise<{ url: string; completed: IBillingEvent | null }>;
  createPortalSession(customerId: string, returnUrl: string): Promise<{ url: string }>;
  /** Verifies the signature over the RAW body and translates the event; throws AppError 400 when invalid. */
  verifyWebhook(rawBody: Buffer, signature: string | undefined): IBillingEvent;
}
