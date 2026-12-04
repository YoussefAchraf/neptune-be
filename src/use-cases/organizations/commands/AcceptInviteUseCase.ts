/**
 * LAYER    use-cases/organizations/commands
 * ROLE     POST /v1/org-invites/accept: the signed-in invitee joins the organization with the invited role.
 * RULES    Unknown, expired or used token -> 400 TOKEN_INVALID. The invite is personal: the session's email must
 *          be the invited address (403 FORBIDDEN otherwise). One organization per user (v1) -> 409 CONFLICT.
 *          Returns the whoami view, now with the organization.
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IOrganizationRepository } from '../../../domain/interfaces/IOrganizationRepository';
import type { ISecureTokenGenerator } from '../../../domain/interfaces/ISecureTokenGenerator';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';
import { toCurrentUserView } from '../../auth/queries/GetCurrentUserUseCase';
import type { ICurrentUserView } from '../../auth/queries/GetCurrentUserUseCase';

export class AcceptInviteUseCase {
  constructor(
    private readonly organizations: IOrganizationRepository,
    private readonly users: IUserRepository,
    private readonly tokens: ISecureTokenGenerator,
    private readonly clock: IClock,
    private readonly logger: ILogger,
  ) {}

  async execute(userId: string, token: string): Promise<ICurrentUserView> {
    const now = this.clock.now();
    const invite = await this.organizations.findInviteByTokenHash(this.tokens.hash(token));
    if (!invite || invite.acceptedAt !== null || invite.expiresAt <= now) throw AppError.tokenInvalid();
    const user = await this.users.findById(userId);
    if (!user) throw AppError.unauthenticated();
    if (user.email !== invite.email) throw AppError.forbidden('This invitation was sent to another email address');
    if (await this.organizations.findMembershipOf(userId)) throw AppError.conflict('You already belong to an organization');
    const joined = await this.organizations.acceptInvite(invite.id, { organizationId: invite.organizationId, userId, orgRole: invite.orgRole }, now);
    if (!joined) throw AppError.conflict('You already belong to an organization');
    this.logger.info('organization.invite_accepted', { userId, organizationId: invite.organizationId, inviteId: invite.id });
    return toCurrentUserView(user, await this.organizations.findMembershipOf(userId));
  }
}
