/**
 * LAYER    use-cases/photos
 * ROLE     Who may see a pollution photo (ADR 0010, Q-004): the session owner, super admins, and moderators of the
 *          spot's region. Organization members never (no identifiers rule, Q-007). Everybody else gets the same
 *          404 as for a missing photo.
 */
import type { IAccessTokenClaims } from '../../domain/interfaces/IAccessTokenService';
import type { IModerationRepository } from '../../domain/interfaces/IModerationRepository';
import { inScope } from '../moderation/moderationScope';

export const MAX_PHOTOS_PER_SESSION = 3;

export async function canViewPhotos(actor: IAccessTokenClaims, ownerId: string | null, spot: { countryCode: string; adminAreaCode: string },
  moderation: IModerationRepository): Promise<boolean> {
  if (ownerId !== null && ownerId === actor.userId) return true;
  if (actor.platformRole === 'super_admin') return true;
  if (actor.platformRole !== 'moderator') return false;
  return inScope(await moderation.regionsOf(actor.userId), spot);
}
