/**
 * LAYER    use-cases/organizations/commands
 * ROLE     POST /v1/admin/organizations (super admin): create a tenant with its plan and regions. The first
 *          admin joins through an invite (POST /orgs/{slug}/invites, allowed to super admins).
 */
import type { OrganizationPlan } from '../../../domain/constants/organizations';
import { AppError } from '../../../domain/errors/AppError';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IIdGenerator } from '../../../domain/interfaces/IIdGenerator';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IOrganization, IOrganizationRegion, IOrganizationRepository } from '../../../domain/interfaces/IOrganizationRepository';
import { requireSuperAdmin } from '../organizationAccess';
import { normalizeRegions } from '../regions';

export interface ICreateOrganizationCommand {
  name: string;
  slug: string;
  plan: OrganizationPlan;
  regions: IOrganizationRegion[];
}

export class CreateOrganizationUseCase {
  constructor(
    private readonly organizations: IOrganizationRepository,
    private readonly ids: IIdGenerator,
    private readonly clock: IClock,
    private readonly logger: ILogger,
  ) {}

  async execute(actor: IAccessTokenClaims, command: ICreateOrganizationCommand): Promise<IOrganization> {
    requireSuperAdmin(actor);
    const regions = normalizeRegions(command.plan, command.regions);
    if (await this.organizations.findBySlug(command.slug)) throw AppError.conflict('This slug is already used');
    const organization: IOrganization = {
      id: this.ids.next(),
      name: command.name.trim(),
      slug: command.slug,
      plan: command.plan,
      subscriptionStatus: 'none',
      createdAt: this.clock.now(),
    };
    await this.organizations.create(organization, regions);
    this.logger.info('organization.created', { userId: actor.userId, organizationId: organization.id, plan: organization.plan });
    return organization;
  }
}
