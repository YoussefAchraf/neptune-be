/**
 * LAYER    use-cases/photos/commands
 * ROLE     DELETE /v1/photos/{photoId} (task 015): only the session owner removes a photo; anyone else (and a
 *          missing photo) gets 404.
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IPhotoStore } from '../../../domain/interfaces/IPhotoStore';

export class DeletePhotoUseCase {
  constructor(private readonly photos: IPhotoStore, private readonly logger: ILogger) {}

  async execute(actor: IAccessTokenClaims, photoId: string): Promise<void> {
    const access = await this.photos.findAccess(photoId);
    if (!access || access.ownerId !== actor.userId || !(await this.photos.delete(photoId))) throw AppError.notFound('Photo');
    this.logger.info('photo.deleted', { userId: actor.userId, photoId });
  }
}
