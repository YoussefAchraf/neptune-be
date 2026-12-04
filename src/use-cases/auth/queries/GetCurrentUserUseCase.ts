/**
 * LAYER    use-cases/<feature>/queries  (CQRS: QUERY = reads, never changes state)
 * ROLE     GET /v1/auth/whoami: the signed-in user as the app shell needs it (auth.yaml 2.0.0 User).
 * PATTERN  Query use case: the user row plus the organization membership (task 010; null without one).
 * RULES    Single public method execute() (lint). A user deleted or disabled after the access token was
 *          issued is "not authenticated" (401), not a 404 or 403.
 */
import type { OrgRole } from '../../../domain/constants/roles';
import type { User } from '../../../domain/entities/User';
import { AppError } from '../../../domain/errors/AppError';
import type { IMembershipLookup, IMembershipView } from '../../../domain/interfaces/IOrganizationRepository';
import type { ICurrentUserDetails, IUserReadRepository } from '../../../domain/interfaces/IUserReadRepository';

export interface IGetCurrentUserQuery {
  userId: string;
}

export interface ICurrentUserView extends ICurrentUserDetails {
  readonly organization: { readonly id: string; readonly slug: string; readonly name: string; readonly orgRole: OrgRole } | null;
}

/** The same view from an entity, for commands that already hold the User (login, email confirmation, profile). */
export function toCurrentUserView(user: User, organization: IMembershipView | null = null): ICurrentUserView {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    platformRole: user.platformRole,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    healthConsentAt: user.healthConsentAt,
    preferredSport: user.preferredSport,
    homeRegion: user.homeRegion,
    createdAt: user.createdAt,
    organization,
  };
}

export class GetCurrentUserUseCase {
  constructor(private readonly userReads: IUserReadRepository, private readonly memberships: IMembershipLookup) {}

  async execute(query: IGetCurrentUserQuery): Promise<ICurrentUserView> {
    const user = await this.userReads.findCurrentUser(query.userId);
    if (!user || user.status === 'disabled') throw AppError.unauthenticated('Session no longer valid');
    return { ...user, organization: await this.memberships.findMembershipOf(user.id) };
  }
}
