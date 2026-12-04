/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND)
 * ROLE     PATCH /v1/account: the signed-in user edits their own display name, preferred sport, home region.
 * RULES    Absent field = unchanged, null clears (the entity validates). A user deleted or disabled since the
 *          access token was issued -> 401 (same rule as whoami). Returns the whoami view.
 */
import type { IUserProfileChanges } from '../../../domain/entities/User';
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IMembershipLookup } from '../../../domain/interfaces/IOrganizationRepository';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';
import { toCurrentUserView } from '../../auth/queries/GetCurrentUserUseCase';
import type { ICurrentUserView } from '../../auth/queries/GetCurrentUserUseCase';

export class UpdateProfileUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly clock: IClock,
    private readonly memberships: IMembershipLookup,
  ) {}

  async execute(command: { userId: string; changes: IUserProfileChanges }): Promise<ICurrentUserView> {
    const user = await this.users.findById(command.userId);
    if (!user || user.status === 'disabled') throw AppError.unauthenticated('Session no longer valid');
    user.updateProfile(command.changes, this.clock.now());
    await this.users.save(user);
    return toCurrentUserView(user, await this.memberships.findMembershipOf(user.id));
  }
}
