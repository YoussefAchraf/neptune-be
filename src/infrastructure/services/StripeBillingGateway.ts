/**
 * LAYER    infrastructure/services (ADAPTER)
 * ROLE     IBillingGateway on Stripe (task 012) with the official SDK (stripe 23.2.0, API version pinned by the
 *          SDK: 2026-11-18). Hosted Checkout in subscription mode, the customer portal, and webhook signature
 *          verification over the raw body (Stripe-Signature, default 300 s tolerance).
 * RULES    The organization id travels in checkout `client_reference_id` and in subscription metadata, so every
 *          subscription event maps back to its organization. Plans map to the owner's price ids (env); an
 *          unknown price leaves the plan unchanged. Stripe statuses fold into Neptune's five.
 */
import stripeSdk from 'stripe';
import type { SubscriptionStatus } from '../../domain/constants/organizations';
import { AppError } from '../../domain/errors/AppError';
import type { IBillingEvent, IBillingGateway, ICheckoutRequest, PaidPlan } from '../../domain/interfaces/IBillingGateway';

export interface IStripeSettings {
  secretKey: string;
  webhookSecret: string;
  prices: Record<PaidPlan, string>;
}

const STATUS: Record<string, SubscriptionStatus> = {
  active: 'active',
  trialing: 'trialing',
  past_due: 'past_due',
  unpaid: 'past_due',
  paused: 'past_due',
  canceled: 'canceled',
  incomplete_expired: 'canceled',
  incomplete: 'none',
};

function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === 'string' ? value : value.id;
}

export class StripeBillingGateway implements IBillingGateway {
  readonly mode = 'stripe' as const;
  private readonly stripe: stripeSdk.Stripe;

  constructor(private readonly settings: IStripeSettings) {
    this.stripe = new stripeSdk(settings.secretKey, { maxNetworkRetries: 2, timeout: 10_000 });
  }

  async createCheckoutSession(request: ICheckoutRequest): Promise<{ url: string; completed: null }> {
    const session = await this.stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: this.settings.prices[request.plan], quantity: 1 }],
      client_reference_id: request.organizationId,
      metadata: { organizationId: request.organizationId, plan: request.plan },
      subscription_data: { metadata: { organizationId: request.organizationId, plan: request.plan } },
      ...(request.customerId ? { customer: request.customerId } : { customer_email: request.customerEmail }),
      success_url: request.successUrl,
      cancel_url: request.cancelUrl,
    });
    if (!session.url) throw new Error('Stripe returned a checkout session without url');
    return { url: session.url, completed: null };
  }

  async createPortalSession(customerId: string, returnUrl: string): Promise<{ url: string }> {
    const session = await this.stripe.billingPortal.sessions.create({ customer: customerId, return_url: returnUrl });
    return { url: session.url };
  }

  verifyWebhook(rawBody: Buffer, signature: string | undefined): IBillingEvent {
    if (!signature) throw AppError.validation({ 'Stripe-Signature': 'validation.required' });
    let event: stripeSdk.Event;
    try {
      event = this.stripe.webhooks.constructEvent(rawBody, signature, this.settings.webhookSecret);
    } catch {
      throw AppError.validation({ 'Stripe-Signature': 'validation.invalid' });
    }
    return this.translate(event);
  }

  private planOf(subscription: stripeSdk.Subscription): PaidPlan | null {
    const priceId = subscription.items.data[0]?.price.id;
    if (priceId === this.settings.prices.pro) return 'pro';
    if (priceId === this.settings.prices.enterprise) return 'enterprise';
    const fromMetadata = subscription.metadata['plan'];
    return fromMetadata === 'pro' || fromMetadata === 'enterprise' ? fromMetadata : null;
  }

  private translate(event: stripeSdk.Event): IBillingEvent {
    const base = { id: event.id, providerType: event.type, organizationId: null, customerId: null, subscriptionId: null, status: null, plan: null };
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        if (session.mode !== 'subscription') return { ...base, type: 'ignored' };
        const plan = session.metadata?.['plan'];
        return {
          ...base,
          type: 'checkout_completed',
          organizationId: session.client_reference_id ?? session.metadata?.['organizationId'] ?? null,
          customerId: idOf(session.customer),
          subscriptionId: idOf(session.subscription),
          status: 'active',
          plan: plan === 'pro' || plan === 'enterprise' ? plan : null,
        };
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const subscription = event.data.object;
        const deleted = event.type === 'customer.subscription.deleted';
        return {
          ...base,
          type: deleted ? 'subscription_deleted' : 'subscription_changed',
          organizationId: subscription.metadata['organizationId'] ?? null,
          customerId: idOf(subscription.customer),
          subscriptionId: subscription.id,
          status: deleted ? 'canceled' : (STATUS[subscription.status] ?? 'none'),
          plan: this.planOf(subscription),
        };
      }
      case 'invoice.payment_failed': {
        const invoice = event.data.object;
        return { ...base, type: 'payment_failed', customerId: idOf(invoice.customer), status: 'past_due' };
      }
      default:
        return { ...base, type: 'ignored' };
    }
  }
}
