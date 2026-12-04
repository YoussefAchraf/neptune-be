/**
 * LAYER    use-cases/organizations/queries
 * ROLE     GET /v1/orgs/{orgSlug}: the organization shell data - plan, status, regions, seats, the caller's role.
 */
import { PLAN_LIMITS } from '../../../domain/constants/organizations';
import type { OrgRole } from '../../../domain/constants/roles';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IOrganization, IOrganizationRegion, IOrganizationRepository } from '../../../domain/interfaces/IOrganizationRepository';
import type { IOrganizationAccess } from '../organizationAccess';
import { canAdminister } from '../organizationAccess';

export interface IOrganizationDetails extends IOrganization {
  readonly regions: IOrganizationRegion[];
  readonly seats: { readonly used: number; readonly limit: number };
  readonly myRole: OrgRole | null;
  readonly canManage: boolean;
}

export class GetOrganizationUseCase {
  constructor(private readonly organizations: IOrganizationRepository, private readonly clock: IClock) {}

  async execute(access: IOrganizationAccess): Promise<IOrganizationDetails> {
    const { organization } = access;
    const [regions, seats] = await Promise.all([
      this.organizations.getRegions(organization.id),
      this.organizations.countSeats(organization.id, this.clock.now()),
    ]);
    return {
      ...organization,
      regions,
      seats: { used: seats.members + seats.pendingInvites, limit: PLAN_LIMITS[organization.plan].seats },
      myRole: access.orgRole,
      canManage: canAdminister(access),
    };
  }
}
