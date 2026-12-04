/**
 * LAYER    interface/controllers
 * ROLE     Organizations HTTP adapter (task 010): super admin tenant management, the organization shell,
 *          members and invites, invite acceptance. Thin: validated input in, presenters out.
 */
import type { Request, Response } from 'express';
import type { AcceptInviteUseCase } from '../../use-cases/organizations/commands/AcceptInviteUseCase';
import type { ChangeMemberRoleUseCase } from '../../use-cases/organizations/commands/ChangeMemberRoleUseCase';
import type { CreateOrganizationUseCase } from '../../use-cases/organizations/commands/CreateOrganizationUseCase';
import type { InviteMemberUseCase } from '../../use-cases/organizations/commands/InviteMemberUseCase';
import type { RemoveMemberUseCase } from '../../use-cases/organizations/commands/RemoveMemberUseCase';
import type { RevokeInviteUseCase } from '../../use-cases/organizations/commands/RevokeInviteUseCase';
import type { SetOrganizationRegionsUseCase } from '../../use-cases/organizations/commands/SetOrganizationRegionsUseCase';
import type { GetOrganizationUseCase } from '../../use-cases/organizations/queries/GetOrganizationUseCase';
import type { ListMembersUseCase } from '../../use-cases/organizations/queries/ListMembersUseCase';
import type { ListOrganizationsUseCase } from '../../use-cases/organizations/queries/ListOrganizationsUseCase';
import { authenticatedUser } from '../middlewares/authenticateMiddleware';
import { organizationAccess } from '../middlewares/organizationAccessMiddleware';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import { presentCurrentUser } from '../presenters/CurrentUserPresenter';
import {
  presentInvite,
  presentMember,
  presentOrganization,
  presentOrganizationDetails,
  presentOrganizationSummary,
  presentRegion,
} from '../presenters/OrganizationPresenter';
import type { AcceptInviteBody, CreateOrganizationBody, InviteBody, MemberRoleBody, RegionsBody } from '../validation/organizationSchemas';

export interface IOrganizationUseCases {
  create: CreateOrganizationUseCase;
  list: ListOrganizationsUseCase;
  setRegions: SetOrganizationRegionsUseCase;
  get: GetOrganizationUseCase;
  listMembers: ListMembersUseCase;
  changeRole: ChangeMemberRoleUseCase;
  removeMember: RemoveMemberUseCase;
  invite: InviteMemberUseCase;
  revokeInvite: RevokeInviteUseCase;
  acceptInvite: AcceptInviteUseCase;
}

export class OrganizationController {
  constructor(private readonly useCases: IOrganizationUseCases) {}

  async create(_req: Request, res: Response): Promise<void> {
    const body = validatedInput<CreateOrganizationBody>(res, 'body');
    const organization = await this.useCases.create.execute(authenticatedUser(res), body);
    res.status(201).json({ organization: presentOrganization(organization) });
  }

  async list(_req: Request, res: Response): Promise<void> {
    const items = await this.useCases.list.execute(authenticatedUser(res));
    res.json({ items: items.map(presentOrganizationSummary) });
  }

  async setRegions(_req: Request, res: Response): Promise<void> {
    const { slug } = validatedInput<{ slug: string }>(res, 'params');
    const { regions } = validatedInput<RegionsBody>(res, 'body');
    const saved = await this.useCases.setRegions.execute(authenticatedUser(res), slug, regions);
    res.json({ regions: saved.map(presentRegion) });
  }

  async get(_req: Request, res: Response): Promise<void> {
    res.json({ organization: presentOrganizationDetails(await this.useCases.get.execute(organizationAccess(res))) });
  }

  async listMembers(_req: Request, res: Response): Promise<void> {
    const view = await this.useCases.listMembers.execute(organizationAccess(res));
    res.json({ members: view.members.map(presentMember), invites: view.invites.map(presentInvite) });
  }

  async changeRole(_req: Request, res: Response): Promise<void> {
    const { userId } = validatedInput<{ userId: string }>(res, 'params');
    const { orgRole } = validatedInput<MemberRoleBody>(res, 'body');
    res.json({ member: presentMember(await this.useCases.changeRole.execute(organizationAccess(res), userId, orgRole)) });
  }

  async removeMember(_req: Request, res: Response): Promise<void> {
    const { userId } = validatedInput<{ userId: string }>(res, 'params');
    await this.useCases.removeMember.execute(organizationAccess(res), userId);
    res.status(204).end();
  }

  async invite(_req: Request, res: Response): Promise<void> {
    const body = validatedInput<InviteBody>(res, 'body');
    res.status(201).json({ invite: presentInvite(await this.useCases.invite.execute(organizationAccess(res), body)) });
  }

  async revokeInvite(_req: Request, res: Response): Promise<void> {
    const { inviteId } = validatedInput<{ inviteId: string }>(res, 'params');
    await this.useCases.revokeInvite.execute(organizationAccess(res), inviteId);
    res.status(204).end();
  }

  async acceptInvite(_req: Request, res: Response): Promise<void> {
    const { token } = validatedInput<AcceptInviteBody>(res, 'body');
    res.json(presentCurrentUser(await this.useCases.acceptInvite.execute(authenticatedUser(res).userId, token)));
  }
}
