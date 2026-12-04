/**
 * LAYER    use-cases/organizations/queries
 * ROLE     GET /v1/admin/organizations (super admin): every tenant with plan, regions and seat usage.
 */
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IOrganizationRepository, IOrganizationSummary } from '../../../domain/interfaces/IOrganizationRepository';
import { requireSuperAdmin } from '../organizationAccess';

const MAX_ORGANIZATIONS = 200;

export class ListOrganizationsUseCase {
  constructor(private readonly organizations: IOrganizationRepository) {}

  async execute(actor: IAccessTokenClaims): Promise<IOrganizationSummary[]> {
    requireSuperAdmin(actor);
    return this.organizations.listSummaries(MAX_ORGANIZATIONS);
  }
}
