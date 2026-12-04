/**
 * LAYER    use-cases/moderation/queries
 * ROLE     GET /v1/moderation/scope (task 014): the regions the caller moderates (super admin: all), shown on
 *          the moderation page; 403 for anyone else.
 */
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IModerationRepository, IModeratorRegion } from '../../../domain/interfaces/IModerationRepository';
import { moderationScope } from '../moderationScope';

export class GetModerationScopeUseCase {
  constructor(private readonly moderation: IModerationRepository) {}

  async execute(actor: IAccessTokenClaims): Promise<{ allRegions: boolean; regions: IModeratorRegion[] }> {
    const scope = await moderationScope(actor, this.moderation);
    return scope === null ? { allRegions: true, regions: [] } : { allRegions: false, regions: [...scope] };
  }
}
