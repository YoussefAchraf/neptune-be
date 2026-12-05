/**
 * LAYER    use-cases/organizations/commands
 * ROLE     PATCH /v1/orgs/{orgSlug}/members/{userId} (admins): change a member's role.
 * RULES    Invariant: the organization keeps at least one admin (409 CONFLICT when demoting the last one).
 */
import type { OrgRole } from '../../../domain/constants/roles';
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IOrganizationMember, IOrganizationRepository } from '../../../domain/interfaces/IOrganizationRepository';
import type { IOrganizationAccess } from '../organizationAccess';
import { requireAdmin } from '../organizationAccess';

export class ChangeMemberRoleUseCase {
  constructor(private readonly organizations: IOrganizationRepository, private readonly clock: IClock, private readonly logger: ILogger) {}

  async execute(access: IOrganizationAccess, userId: string, orgRole: OrgRole): Promise<IOrganizationMember> {
    requireAdmin(access);
    const id = access.organization.id;
    const member = await this.organizations.findMember(id, userId);
    if (!member) throw AppError.notFound('Member');
    if (member.orgRole === orgRole) return member;
    if (member.orgRole === 'admin') {
      const { admins } = await this.organizations.countSeats(id, this.clock.now());
      if (admins <= 1) throw AppError.conflict('An organization keeps at least one admin');
    }
    await this.organizations.updateMemberRole(id, userId, orgRole);
    this.logger.info('organization.member_role_changed', { userId: access.actor.userId, organizationId: id, memberId: userId, orgRole });
    return { ...member, orgRole };
  }
}
