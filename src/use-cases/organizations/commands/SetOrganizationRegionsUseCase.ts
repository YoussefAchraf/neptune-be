/**
 * LAYER    use-cases/organizations/commands
 * ROLE     PUT /v1/admin/organizations/{slug}/regions (super admin): replace the regions (Q-006 limits per plan).
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IOrganizationRegion, IOrganizationRepository } from '../../../domain/interfaces/IOrganizationRepository';
import { requireSuperAdmin } from '../organizationAccess';
import { normalizeRegions } from '../regions';

export class SetOrganizationRegionsUseCase {
  constructor(private readonly organizations: IOrganizationRepository, private readonly logger: ILogger) {}

  async execute(actor: IAccessTokenClaims, slug: string, regions: IOrganizationRegion[]): Promise<IOrganizationRegion[]> {
    requireSuperAdmin(actor);
    const organization = await this.organizations.findBySlug(slug);
    if (!organization) throw AppError.notFound('Organization');
    const normalized = normalizeRegions(organization.plan, regions);
    await this.organizations.replaceRegions(organization.id, normalized);
    this.logger.info('organization.regions_set', { userId: actor.userId, organizationId: organization.id, count: normalized.length });
    return normalized;
  }
}
