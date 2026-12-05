/**
 * LAYER    use-cases/organizations
 * ROLE     Who may act on an organization (task 010, ADR 0006): its members (analyst or admin) and super admins.
 * RULES    Unknown slug and "not a member" give the SAME 404 (no tenant enumeration). Super admins pass with
 *          orgRole null, and every super admin access is logged (audit). Admin-only actions call requireAdmin.
 */
import type { OrgRole } from '../../domain/constants/roles';
import { AppError } from '../../domain/errors/AppError';
import type { IAccessTokenClaims } from '../../domain/interfaces/IAccessTokenService';
import type { ILogger } from '../../domain/interfaces/ILogger';
import type { IOrganization, IOrganizationRepository } from '../../domain/interfaces/IOrganizationRepository';

export interface IOrganizationAccess {
  readonly organization: IOrganization;
  readonly actor: IAccessTokenClaims;
  /** Null for a super admin acting on an organization they do not belong to. */
  readonly orgRole: OrgRole | null;
}

export class ResolveOrganizationAccessUseCase {
  constructor(private readonly organizations: IOrganizationRepository, private readonly logger: ILogger) {}

  async execute(actor: IAccessTokenClaims, slug: string): Promise<IOrganizationAccess> {
    const organization = await this.organizations.findBySlug(slug);
    if (!organization) throw AppError.notFound('Organization');
    const membership = await this.organizations.findMembershipOf(actor.userId);
    if (membership?.id === organization.id) return { organization, actor, orgRole: membership.orgRole };
    if (actor.platformRole === 'super_admin') {
      this.logger.info('organization.super_admin_access', { userId: actor.userId, organizationId: organization.id });
      return { organization, actor, orgRole: null };
    }
    throw AppError.notFound('Organization');
  }
}

export function canAdminister(access: IOrganizationAccess): boolean {
  return access.orgRole === 'admin' || access.actor.platformRole === 'super_admin';
}

export function requireAdmin(access: IOrganizationAccess): void {
  if (!canAdminister(access)) throw AppError.forbidden('Organization admins only');
}

export function requireSuperAdmin(actor: IAccessTokenClaims): void {
  if (actor.platformRole !== 'super_admin') throw AppError.forbidden();
}
