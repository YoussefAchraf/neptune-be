/**
 * LAYER    use-cases/<feature>/queries  (CQRS: QUERY = reads, never changes state)
 * ROLE     GET /v1/auth/whoami: the signed-in user as the app shell needs it (auth.yaml 2.0.0 User).
 * PATTERN  Query use case: one read-port call -> view. The organization membership joins in task 010
 *          (null until then - contract-compliant: OrganizationMembership is nullable).
 * RULES    Single public method execute() (lint). A user deleted or disabled after the access token was
 *          issued is "not authenticated" (401), not a 404 or 403.
 */
import type { OrgRole } from '../../../domain/constants/roles';
import { AppError } from '../../../domain/errors/AppError';
import type { ICurrentUserDetails, IUserReadRepository } from '../../../domain/interfaces/IUserReadRepository';

export interface IGetCurrentUserQuery {
  userId: string;
}

export interface ICurrentUserView extends ICurrentUserDetails {
  readonly organization: { readonly id: string; readonly slug: string; readonly name: string; readonly orgRole: OrgRole } | null;
}

export class GetCurrentUserUseCase {
  constructor(private readonly userReads: IUserReadRepository) {}

  async execute(query: IGetCurrentUserQuery): Promise<ICurrentUserView> {
    const user = await this.userReads.findCurrentUser(query.userId);
    if (!user || user.status === 'disabled') throw AppError.unauthenticated('Session no longer valid');
    return { ...user, organization: null };
  }
}
