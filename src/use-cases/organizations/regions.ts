/**
 * LAYER    use-cases/organizations
 * ROLE     Region list rules (Q-006): uppercase country, no duplicates, at most the plan's limit; ngo_free sees
 *          every region, so its list is informative only and capped at 50.
 */
import { PLAN_LIMITS } from '../../domain/constants/organizations';
import type { OrganizationPlan } from '../../domain/constants/organizations';
import { AppError } from '../../domain/errors/AppError';
import type { IOrganizationRegion } from '../../domain/interfaces/IOrganizationRepository';

const MAX_LISTED_REGIONS = 50;

export function normalizeRegions(plan: OrganizationPlan, regions: readonly IOrganizationRegion[]): IOrganizationRegion[] {
  const unique = new Map<string, IOrganizationRegion>();
  for (const region of regions) {
    const value = { countryCode: region.countryCode.toUpperCase(), adminAreaCode: region.adminAreaCode.toUpperCase() };
    unique.set(`${value.countryCode}:${value.adminAreaCode}`, value);
  }
  const limit = PLAN_LIMITS[plan].regions ?? MAX_LISTED_REGIONS;
  if (unique.size > limit) throw AppError.validation({ regions: 'validation.tooManyRegions' });
  return [...unique.values()];
}
