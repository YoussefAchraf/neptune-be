/**
 * LAYER    infrastructure/services (ADAPTER)
 * ROLE     IBillingGateway used when STRIPE_SECRET_KEY is unset (task 012): the checkout "succeeds" at once (the
 *          returned event is applied like a webhook) and redirects to the app's success URL, the portal returns
 *          to the billing page. Makes the whole flow clickable locally and in demos, without any payment.
 * RULES    Refuses every webhook (no secret = no proof). Ids are prefixed `fake_` so they can never be mistaken
 *          for Stripe ids.
 */
import { randomUUID } from 'node:crypto';
import { AppError } from '../../domain/errors/AppError';
import type { IBillingEvent, IBillingGateway, ICheckoutRequest } from '../../domain/interfaces/IBillingGateway';

export class FakeBillingGateway implements IBillingGateway {
  readonly mode = 'fake' as const;

  createCheckoutSession(request: ICheckoutRequest): Promise<{ url: string; completed: IBillingEvent }> {
    const completed: IBillingEvent = {
      id: `fake_evt_${randomUUID()}`,
      providerType: 'fake.checkout.completed',
      type: 'checkout_completed',
      organizationId: request.organizationId,
      customerId: request.customerId ?? `fake_cus_${request.organizationId}`,
      subscriptionId: `fake_sub_${randomUUID()}`,
      status: 'active',
      plan: request.plan,
    };
    return Promise.resolve({ url: request.successUrl, completed });
  }

  createPortalSession(_customerId: string, returnUrl: string): Promise<{ url: string }> {
    return Promise.resolve({ url: returnUrl });
  }

  verifyWebhook(): IBillingEvent {
    throw AppError.validation({ 'Stripe-Signature': 'validation.invalid' });
  }
}
