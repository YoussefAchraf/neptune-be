/**
 * LAYER    use-cases/organizations/commands
 * ROLE     DELETE /v1/orgs/{orgSlug}/invites/{id} (admins): cancel a pending invite (its link stops working).
 */
import { AppError } from '../../../domain/errors/AppError';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IOrganizationRepository } from '../../../domain/interfaces/IOrganizationRepository';
import type { IOrganizationAccess } from '../organizationAccess';
import { requireAdmin } from '../organizationAccess';

export class RevokeInviteUseCase {
  constructor(private readonly organizations: IOrganizationRepository, private readonly logger: ILogger) {}

  async execute(access: IOrganizationAccess, inviteId: string): Promise<void> {
    requireAdmin(access);
    if (!(await this.organizations.deleteInvite(access.organization.id, inviteId))) throw AppError.notFound('Invite');
    this.logger.info('organization.invite_revoked', { userId: access.actor.userId, organizationId: access.organization.id, inviteId });
  }
}
