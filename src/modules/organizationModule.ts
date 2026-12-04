/**
 * LAYER    modules (composition root)
 * ROLE     Organizations (task 010): three routers sharing one controller - super admin, organization, invitee.
 */
import type { FeatureModuleFactory, ISharedDependencies } from './types';
import { OrganizationController } from '../interface/controllers/OrganizationController';
import { authenticate } from '../interface/middlewares/authenticateMiddleware';
import { resolveOrganization } from '../interface/middlewares/organizationAccessMiddleware';
import { adminOrganizationRoutes, orgInviteRoutes, orgRoutes } from '../interface/routes/organizationRoutes';
import { AcceptInviteUseCase } from '../use-cases/organizations/commands/AcceptInviteUseCase';
import { ChangeMemberRoleUseCase } from '../use-cases/organizations/commands/ChangeMemberRoleUseCase';
import { CreateOrganizationUseCase } from '../use-cases/organizations/commands/CreateOrganizationUseCase';
import { InviteMemberUseCase } from '../use-cases/organizations/commands/InviteMemberUseCase';
import { RemoveMemberUseCase } from '../use-cases/organizations/commands/RemoveMemberUseCase';
import { RevokeInviteUseCase } from '../use-cases/organizations/commands/RevokeInviteUseCase';
import { SetOrganizationRegionsUseCase } from '../use-cases/organizations/commands/SetOrganizationRegionsUseCase';
import { ResolveOrganizationAccessUseCase } from '../use-cases/organizations/organizationAccess';
import { GetOrganizationUseCase } from '../use-cases/organizations/queries/GetOrganizationUseCase';
import { ListMembersUseCase } from '../use-cases/organizations/queries/ListMembersUseCase';
import { ListOrganizationsUseCase } from '../use-cases/organizations/queries/ListOrganizationsUseCase';

function controllerFor(deps: ISharedDependencies): OrganizationController {
  const { organizations, users } = deps.repositories;
  const { clock, ids, logger } = deps;
  return new OrganizationController({
    create: new CreateOrganizationUseCase(organizations, ids, clock, logger),
    list: new ListOrganizationsUseCase(organizations),
    setRegions: new SetOrganizationRegionsUseCase(organizations, logger),
    get: new GetOrganizationUseCase(organizations, clock),
    listMembers: new ListMembersUseCase(organizations, clock),
    changeRole: new ChangeMemberRoleUseCase(organizations, clock, logger),
    removeMember: new RemoveMemberUseCase(organizations, clock, logger),
    invite: new InviteMemberUseCase(organizations, deps.secureTokens, deps.accountMailer, ids, clock, logger),
    revokeInvite: new RevokeInviteUseCase(organizations, logger),
    acceptInvite: new AcceptInviteUseCase(organizations, users, deps.secureTokens, clock, logger),
  });
}

export const createAdminOrganizationsModule: FeatureModuleFactory = (deps) => ({
  name: 'admin-organizations',
  basePath: '/admin/organizations',
  router: adminOrganizationRoutes(controllerFor(deps), authenticate({ accessTokens: deps.accessTokens })),
});

export const createOrgsModule: FeatureModuleFactory = (deps) => ({
  name: 'orgs',
  basePath: '/orgs',
  router: orgRoutes(
    controllerFor(deps),
    authenticate({ accessTokens: deps.accessTokens }),
    resolveOrganization(new ResolveOrganizationAccessUseCase(deps.repositories.organizations, deps.logger)),
  ),
});

export const createOrgInvitesModule: FeatureModuleFactory = (deps) => ({
  name: 'org-invites',
  basePath: '/org-invites',
  router: orgInviteRoutes(controllerFor(deps), authenticate({ accessTokens: deps.accessTokens })),
});
