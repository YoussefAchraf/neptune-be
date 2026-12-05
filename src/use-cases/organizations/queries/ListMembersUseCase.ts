/**
 * LAYER    use-cases/organizations/queries
 * ROLE     GET /v1/orgs/{orgSlug}/members: members (any member may read); pending invites for admins only.
 */
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IOrganizationInvite, IOrganizationMember, IOrganizationRepository } from '../../../domain/interfaces/IOrganizationRepository';
import type { IOrganizationAccess } from '../organizationAccess';
import { canAdminister } from '../organizationAccess';

export interface IMembersView {
  readonly members: IOrganizationMember[];
  readonly invites: IOrganizationInvite[];
}

export class ListMembersUseCase {
  constructor(private readonly organizations: IOrganizationRepository, private readonly clock: IClock) {}

  async execute(access: IOrganizationAccess): Promise<IMembersView> {
    const id = access.organization.id;
    const [members, invites] = await Promise.all([
      this.organizations.listMembers(id),
      canAdminister(access) ? this.organizations.listPendingInvites(id, this.clock.now()) : Promise.resolve([]),
    ]);
    return { members, invites };
  }
}
