/**
 * LAYER    use-cases/photos/queries
 * ROLE     GET /v1/photos/{photoId} (task 015): the image bytes for the owner, super admins and moderators of the
 *          spot's region; the same 404 for a missing photo and a forbidden one.
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IModerationRepository } from '../../../domain/interfaces/IModerationRepository';
import type { IPhotoMeta, IPhotoStore } from '../../../domain/interfaces/IPhotoStore';
import { canViewPhotos } from '../photoAccess';

export class ReadPhotoUseCase {
  constructor(private readonly photos: IPhotoStore, private readonly moderation: IModerationRepository) {}

  async execute(actor: IAccessTokenClaims, photoId: string): Promise<{ photo: IPhotoMeta; data: Buffer }> {
    const access = await this.photos.findAccess(photoId);
    if (!access || !(await canViewPhotos(actor, access.ownerId, access.spot, this.moderation))) throw AppError.notFound('Photo');
    const data = await this.photos.readData(photoId);
    if (!data) throw AppError.notFound('Photo');
    return { photo: access.photo, data };
  }
}
