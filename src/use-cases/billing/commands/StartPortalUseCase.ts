/**
 * LAYER    use-cases/billing/commands
 * ROLE     POST /v1/orgs/{orgSlug}/billing/portal-session (task 012): an organization admin opens the provider's
 *          customer portal (payment method, invoices, plan change, cancel) and comes back to the billing page.
 * RULES    Admins only. Needs a billing account (a first checkout) - else 409.
 */
import { billingPageUrl } from './StartCheckoutUseCase';
import { AppError } from '../../../domain/errors/AppError';
import type { IBillingGateway } from '../../../domain/interfaces/IBillingGateway';
import type { IBillingRepository } from '../../../domain/interfaces/IBillingRepository';
import type { IOrganizationAccess } from '../../organizations/organizationAccess';
import { requireAdmin } from '../../organizations/organizationAccess';

export class StartPortalUseCase {
  constructor(private readonly gateway: IBillingGateway, private readonly billing: IBillingRepository, private readonly appBaseUrl: string) {}

  async execute(access: IOrganizationAccess): Promise<{ url: string }> {
    requireAdmin(access);
    const account = await this.billing.getBilling(access.organization.id);
    if (!account?.customerId) throw AppError.conflict('The organization has no billing account yet');
    return this.gateway.createPortalSession(account.customerId, billingPageUrl(this.appBaseUrl, access.organization.slug, ''));
  }
}
