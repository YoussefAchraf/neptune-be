/**
 * LAYER    interface/presenters
 * ROLE     The WHITELIST of what the signed-in user sees about themself: contracts/openapi/auth.yaml 2.0.0
 *          `User` inside `UserEnvelope` (login 200, whoami 200).
 * PATTERN  Presenter: presentCurrentUser(view) -> ICurrentUserEnvelope. Controllers never res.json(entity).
 * RULES    Timestamps the contract exposes as booleans stay booleans (emailVerified, healthConsent): the
 *          client needs the state, not when it changed. passwordHash, updatedAt, deletion data never leave.
 */
import type { OrgRole, PlatformRole, UserStatus } from '../../domain/constants/roles';
import type { WaterSport } from '../../domain/constants/waterSports';
import type { ICurrentUserView } from '../../use-cases/auth/queries/GetCurrentUserUseCase';

export interface ICurrentUserResponse {
  id: string;
  email: string;
  displayName: string;
  platformRole: PlatformRole;
  status: UserStatus;
  emailVerified: boolean;
  healthConsent: boolean;
  preferredSport: WaterSport | null;
  homeRegion: string | null;
  organization: { id: string; slug: string; name: string; orgRole: OrgRole } | null;
  createdAt: string;
}

export interface ICurrentUserEnvelope {
  user: ICurrentUserResponse;
}

export function presentCurrentUser(view: ICurrentUserView): ICurrentUserEnvelope {
  return {
    user: {
      id: view.id,
      email: view.email,
      displayName: view.displayName,
      platformRole: view.platformRole,
      status: view.status,
      emailVerified: view.emailVerifiedAt !== null,
      healthConsent: view.healthConsentAt !== null,
      preferredSport: view.preferredSport,
      homeRegion: view.homeRegion,
      organization: view.organization
        ? { id: view.organization.id, slug: view.organization.slug, name: view.organization.name, orgRole: view.organization.orgRole }
        : null,
      createdAt: view.createdAt.toISOString(),
    },
  };
}
