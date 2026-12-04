/**
 * LAYER    use-cases/moderation/commands
 * ROLE     Super admin moderator management (task 014): POST /v1/admin/moderators (by email) and
 *          PUT /v1/admin/moderators/{userId}/regions. Regions set = platform role `moderator`; an empty list
 *          turns the user back into a `waterman` (and removes the regions).
 * RULES    Super admins are never changed here (they already see every region) -> 409. The new role reaches
 *          the access token at the next refresh (<= 15 min); region checks read the database at once.
 */
import type { User } from '../../../domain/entities/User';
import { AppError } from '../../../domain/errors/AppError';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IModerationRepository, IModerator, IModeratorRegion } from '../../../domain/interfaces/IModerationRepository';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';
import { requireSuperAdmin } from '../../organizations/organizationAccess';
import { normalizeModeratorRegions } from '../moderationScope';

export type ModeratorTarget = { userId: string } | { email: string };

export class AssignModeratorUseCase {
  constructor(private readonly users: IUserRepository, private readonly moderation: IModerationRepository, private readonly clock: IClock,
    private readonly logger: ILogger) {}

  async execute(actor: IAccessTokenClaims, target: ModeratorTarget, regions: readonly IModeratorRegion[]): Promise<IModerator> {
    requireSuperAdmin(actor);
    const normalized = normalizeModeratorRegions(regions);
    const user: User | null = 'userId' in target ? await this.users.findById(target.userId) : await this.users.findByEmail(target.email.trim().toLowerCase());
    if (!user) throw AppError.notFound('User');
    if (user.platformRole === 'super_admin') throw AppError.conflict('Super admins already moderate every region');
    user.changePlatformRole(normalized.length > 0 ? 'moderator' : 'waterman', this.clock.now());
    await this.users.save(user);
    await this.moderation.replaceRegions(user.id, normalized);
    this.logger.info('moderation.moderator_set', { userId: actor.userId, targetUserId: user.id, regions: normalized.length });
    return { userId: user.id, email: user.email, displayName: user.displayName, regions: normalized };
  }
}
