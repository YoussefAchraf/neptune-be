/**
 * LAYER    use-cases/organizations/commands
 * ROLE     DELETE /v1/orgs/{orgSlug}/members/{userId}: an admin removes a member, or a member leaves.
 * RULES    Invariant: the last admin can neither be removed nor leave (409 CONFLICT).
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IOrganizationRepository } from '../../../domain/interfaces/IOrganizationRepository';
import type { IOrganizationAccess } from '../organizationAccess';
import { requireAdmin } from '../organizationAccess';

export class RemoveMemberUseCase {
  constructor(private readonly organizations: IOrganizationRepository, private readonly clock: IClock, private readonly logger: ILogger) {}

  async execute(access: IOrganizationAccess, userId: string): Promise<void> {
    if (userId !== access.actor.userId) requireAdmin(access);
    const id = access.organization.id;
    const member = await this.organizations.findMember(id, userId);
    if (!member) throw AppError.notFound('Member');
    if (member.orgRole === 'admin') {
      const { admins } = await this.organizations.countSeats(id, this.clock.now());
      if (admins <= 1) throw AppError.conflict('An organization keeps at least one admin');
    }
    await this.organizations.removeMember(id, userId);
    this.logger.info('organization.member_removed', { userId: access.actor.userId, organizationId: id, memberId: userId });
  }
}
