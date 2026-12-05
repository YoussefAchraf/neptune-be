/**
 * LAYER    use-cases/billing/commands
 * ROLE     POST /v1/orgs/{orgSlug}/billing/checkout-session (task 012): an organization admin starts a hosted
 *          checkout for `pro` or `enterprise` and gets the URL to redirect to. With the fake gateway the checkout
 *          completes at once (its event goes through ApplyBillingEventUseCase, like a webhook).
 * RULES    Admins only (super admins act for support). ngo_free is granted, never sold (409). An organization
 *          with a live subscription changes plan in the portal, not with a second subscription (409).
 */
import type { ApplyBillingEventUseCase } from './ApplyBillingEventUseCase';
import { AppError } from '../../../domain/errors/AppError';
import type { IBillingGateway, PaidPlan } from '../../../domain/interfaces/IBillingGateway';
import type { IBillingRepository } from '../../../domain/interfaces/IBillingRepository';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IUserReadRepository } from '../../../domain/interfaces/IUserReadRepository';
import type { IOrganizationAccess } from '../../organizations/organizationAccess';
import { requireAdmin } from '../../organizations/organizationAccess';

const LIVE = new Set(['active', 'trialing', 'past_due']);

export function billingPageUrl(appBaseUrl: string, slug: string, query: string): string {
  return `${appBaseUrl}/org/${encodeURIComponent(slug)}/billing${query}`;
}

export class StartCheckoutUseCase {
  constructor(
    private readonly gateway: IBillingGateway,
    private readonly billing: IBillingRepository,
    private readonly userReads: IUserReadRepository,
    private readonly applyEvent: ApplyBillingEventUseCase,
    private readonly appBaseUrl: string,
    private readonly logger: ILogger,
  ) {}

  async execute(access: IOrganizationAccess, plan: PaidPlan): Promise<{ url: string }> {
    requireAdmin(access);
    const { organization } = access;
    if (organization.plan === 'ngo_free') throw AppError.conflict('ngo_free organizations are granted, not billed');
    const account = await this.billing.getBilling(organization.id);
    if (LIVE.has(organization.subscriptionStatus) && account?.subscriptionId) throw AppError.conflict('The organization already has a subscription: change it in the billing portal');
    const user = await this.userReads.findCurrentUser(access.actor.userId);
    if (!user) throw AppError.unauthenticated();
    const session = await this.gateway.createCheckoutSession({
      organizationId: organization.id,
      plan,
      customerId: account?.customerId ?? null,
      customerEmail: user.email,
      successUrl: billingPageUrl(this.appBaseUrl, organization.slug, '?checkout=success'),
      cancelUrl: billingPageUrl(this.appBaseUrl, organization.slug, '?checkout=canceled'),
    });
    this.logger.info('billing.checkout_started', { organizationId: organization.id, plan, userId: access.actor.userId, provider: this.gateway.mode });
    if (session.completed) await this.applyEvent.execute(session.completed);
    return { url: session.url };
  }
}
