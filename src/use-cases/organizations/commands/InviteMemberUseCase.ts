/**
 * LAYER    use-cases/organizations/commands
 * ROLE     POST /v1/orgs/{orgSlug}/invites (admins, super admins): invite an email address with a role; the email
 *          links to /org-invite#token=. Inviting the same address again replaces the pending invite (new token).
 * RULES    Seats = members + pending invites, limited per plan -> 409 SEAT_LIMIT_REACHED. An address that is
 *          already a member -> 409 CONFLICT. Only the token hash is stored. Never log the email.
 */
import { INVITE_TTL_MS, PLAN_LIMITS } from '../../../domain/constants/organizations';
import type { OrgRole } from '../../../domain/constants/roles';
import { AppError } from '../../../domain/errors/AppError';
import type { IAccountMailer, MailLocale } from '../../../domain/interfaces/IAccountMailer';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IIdGenerator } from '../../../domain/interfaces/IIdGenerator';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IOrganizationInvite, IOrganizationRepository } from '../../../domain/interfaces/IOrganizationRepository';
import type { ISecureTokenGenerator } from '../../../domain/interfaces/ISecureTokenGenerator';
import type { IOrganizationAccess } from '../organizationAccess';
import { requireAdmin } from '../organizationAccess';

export interface IInviteMemberCommand {
  email: string;
  orgRole: OrgRole;
  locale: MailLocale;
}

export class InviteMemberUseCase {
  constructor(
    private readonly organizations: IOrganizationRepository,
    private readonly tokens: ISecureTokenGenerator,
    private readonly mailer: IAccountMailer,
    private readonly ids: IIdGenerator,
    private readonly clock: IClock,
    private readonly logger: ILogger,
  ) {}

  async execute(access: IOrganizationAccess, command: IInviteMemberCommand): Promise<IOrganizationInvite> {
    requireAdmin(access);
    const { organization } = access;
    const email = command.email.trim().toLowerCase();
    const now = this.clock.now();
    const [members, pending] = await Promise.all([
      this.organizations.listMembers(organization.id),
      this.organizations.listPendingInvites(organization.id, now),
    ]);
    if (members.some((member) => member.email === email)) throw AppError.conflict('This person is already a member');
    const replacing = pending.some((invite) => invite.email === email);
    if (!replacing && members.length + pending.length >= PLAN_LIMITS[organization.plan].seats) throw AppError.seatLimitReached();

    const token = this.tokens.generate();
    const invite: IOrganizationInvite = {
      id: this.ids.next(),
      organizationId: organization.id,
      email,
      orgRole: command.orgRole,
      tokenHash: this.tokens.hash(token),
      expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
      acceptedAt: null,
      invitedBy: access.actor.userId,
      createdAt: now,
    };
    await this.organizations.saveInvite(invite);
    await this.mailer.sendOrganizationInvite({ to: email, locale: command.locale, organizationName: organization.name, token });
    this.logger.info('organization.invite_sent', { userId: access.actor.userId, organizationId: organization.id, inviteId: invite.id });
    return invite;
  }
}
