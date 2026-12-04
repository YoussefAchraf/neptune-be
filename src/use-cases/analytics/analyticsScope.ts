/**
 * LAYER    use-cases/analytics
 * ROLE     What an organization may see (Q-006) and the shared query rules of analytics and exports (task 011):
 *          range [from, to) of at most 2 years, optional spot, regions from the organization (ngo_free = all).
 */
import { AppError } from '../../domain/errors/AppError';
import type { IAnalyticsFilter } from '../../domain/interfaces/IAnalyticsRepository';
import type { IOrganizationRepository } from '../../domain/interfaces/IOrganizationRepository';
import type { IOrganizationAccess } from '../organizations/organizationAccess';

export const MAX_RANGE_DAYS = 731;

export interface IAnalyticsQuery {
  from: Date;
  to: Date;
  spotId?: string | undefined;
}

/** ngo_free never pays; a paid plan keeps its data while none / trialing / active / past_due (grace), not once canceled. */
export function subscriptionAllowsData(organization: { plan: string; subscriptionStatus: string }): boolean {
  return organization.plan === 'ngo_free' || organization.subscriptionStatus !== 'canceled';
}

export async function analyticsFilter(organizations: IOrganizationRepository, access: IOrganizationAccess, query: IAnalyticsQuery): Promise<IAnalyticsFilter> {
  if (!subscriptionAllowsData(access.organization)) throw AppError.subscriptionInactive();
  const span = query.to.getTime() - query.from.getTime();
  if (!Number.isFinite(span) || span <= 0 || span > MAX_RANGE_DAYS * 86400000) throw AppError.validation({ to: 'validation.dateRange' });
  const regions = access.organization.plan === 'ngo_free' ? null : await organizations.getRegions(access.organization.id);
  return { from: query.from, to: query.to, spotId: query.spotId ?? null, regions };
}
