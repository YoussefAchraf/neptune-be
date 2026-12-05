/**
 * LAYER    use-cases/billing/queries
 * ROLE     GET /v1/orgs/{orgSlug}/billing (task 012): plan, subscription status, seats used / limit, whether the
 *          organization has a billing account (portal available), the offers it may choose and the provider mode
 *          (`fake` = no payment, local flow). Every member reads it; only admins act (canManage).
 */
import { PLAN_LIMITS } from '../../../domain/constants/organizations';
import type { OrganizationPlan, SubscriptionStatus } from '../../../domain/constants/organizations';
import { PAID_PLANS } from '../../../domain/interfaces/IBillingGateway';
import type { IBillingGateway, PaidPlan } from '../../../domain/interfaces/IBillingGateway';
import type { IBillingRepository } from '../../../domain/interfaces/IBillingRepository';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IOrganizationRepository } from '../../../domain/interfaces/IOrganizationRepository';
import { subscriptionAllowsData } from '../../analytics/analyticsScope';
import type { IOrganizationAccess } from '../../organizations/organizationAccess';
import { canAdminister } from '../../organizations/organizationAccess';

export interface IBillingView {
  plan: OrganizationPlan;
  subscriptionStatus: SubscriptionStatus;
  seats: { used: number; limit: number };
  regionLimit: number | null;
  dataAccess: boolean;
  hasBillingAccount: boolean;
  canManage: boolean;
  provider: 'stripe' | 'fake';
  offers: { plan: PaidPlan; seats: number; regions: number | null }[];
}

export class GetBillingUseCase {
  constructor(
    private readonly organizations: IOrganizationRepository,
    private readonly billing: IBillingRepository,
    private readonly gateway: IBillingGateway,
    private readonly clock: IClock,
  ) {}

  async execute(access: IOrganizationAccess): Promise<IBillingView> {
    const { organization } = access;
    const [seats, account] = await Promise.all([this.organizations.countSeats(organization.id, this.clock.now()), this.billing.getBilling(organization.id)]);
    const limits = PLAN_LIMITS[organization.plan];
    return {
      plan: organization.plan,
      subscriptionStatus: organization.subscriptionStatus,
      seats: { used: seats.members + seats.pendingInvites, limit: limits.seats },
      regionLimit: limits.regions,
      dataAccess: subscriptionAllowsData(organization),
      hasBillingAccount: Boolean(account?.customerId),
      canManage: canAdminister(access),
      provider: this.gateway.mode,
      offers: organization.plan === 'ngo_free' ? [] : PAID_PLANS.map((plan) => ({ plan, seats: PLAN_LIMITS[plan].seats, regions: PLAN_LIMITS[plan].regions })),
    };
  }
}
