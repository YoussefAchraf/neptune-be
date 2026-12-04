/**
 * LAYER    use-cases/moderation/queries
 * ROLE     GET /v1/admin/moderators (super admin, task 014): every moderator with their regions.
 */
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IModerationRepository, IModerator } from '../../../domain/interfaces/IModerationRepository';
import { requireSuperAdmin } from '../../organizations/organizationAccess';

export class ListModeratorsUseCase {
  constructor(private readonly moderation: IModerationRepository) {}

  async execute(actor: IAccessTokenClaims): Promise<IModerator[]> {
    requireSuperAdmin(actor);
    return this.moderation.listModerators();
  }
}
