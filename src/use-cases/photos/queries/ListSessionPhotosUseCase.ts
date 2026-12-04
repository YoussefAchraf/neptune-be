/**
 * LAYER    use-cases/photos/queries
 * ROLE     GET /v1/surf-sessions/{id}/photos (task 015): photo metadata of a session for its owner, super admins
 *          and moderators of its region; 404 for everybody else. Never the bytes.
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IModerationRepository } from '../../../domain/interfaces/IModerationRepository';
import type { IPhotoMeta, IPhotoStore } from '../../../domain/interfaces/IPhotoStore';
import type { ISurfSessionRepository } from '../../../domain/interfaces/ISurfSessionRepository';
import { canViewPhotos } from '../photoAccess';

export class ListSessionPhotosUseCase {
  constructor(private readonly sessions: ISurfSessionRepository, private readonly moderation: IModerationRepository, private readonly photos: IPhotoStore) {}

  async execute(actor: IAccessTokenClaims, surfSessionId: string): Promise<IPhotoMeta[]> {
    if (await this.sessions.findOwned(actor.userId, surfSessionId)) return this.photos.listForSession(surfSessionId);
    if (actor.platformRole === 'super_admin' || actor.platformRole === 'moderator') {
      const session = await this.moderation.findSession(surfSessionId, null);
      if (session && (await canViewPhotos(actor, null, session.spot, this.moderation))) return this.photos.listForSession(surfSessionId);
    }
    throw AppError.notFound('Surf session');
  }
}
