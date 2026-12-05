/**
 * LAYER    use-cases/photos/commands
 * ROLE     POST /v1/surf-sessions/{id}/photos (task 015, ADR 0010): the session owner adds a pollution photo.
 * RULES    Not the owner = 404. The bytes must be a well-formed image of the declared type (magic bytes, header)
 *          no larger than 2000 px a side, else 422; metadata (Exif / XMP / IPTC) is stripped before storage.
 *          4th photo = 409 CONFLICT; budget reached = 409 PHOTO_STORAGE_FULL + warn log. The session enters the
 *          moderation queue (a photo is a pollution report).
 */
import { createHash } from 'node:crypto';
import { AppError } from '../../../domain/errors/AppError';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IIdGenerator } from '../../../domain/interfaces/IIdGenerator';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IPhotoMeta, IPhotoStore } from '../../../domain/interfaces/IPhotoStore';
import type { ISurfSessionRepository } from '../../../domain/interfaces/ISurfSessionRepository';
import { inspectImage } from '../../../domain/services/imageInspection';
import type { PhotoMimeType } from '../../../domain/services/imageInspection';
import { MAX_PHOTOS_PER_SESSION } from '../photoAccess';

const MAX_SIDE_PX = 2000;

export class UploadPhotoUseCase {
  constructor(private readonly sessions: ISurfSessionRepository, private readonly photos: IPhotoStore, private readonly ids: IIdGenerator,
    private readonly clock: IClock, private readonly logger: ILogger, private readonly budgetBytes: number) {}

  async execute(actor: IAccessTokenClaims, surfSessionId: string, mimeType: PhotoMimeType, body: Buffer): Promise<IPhotoMeta> {
    // Defence in depth: the parsers below index bytes, so anything but a Buffer is refused before them.
    if (!(body instanceof Buffer)) throw AppError.validation({ photo: 'validation.photoType' });
    if (!(await this.sessions.findOwned(actor.userId, surfSessionId))) throw AppError.notFound('Surf session');
    const image = inspectImage(body, mimeType);
    if (!image) throw AppError.validation({ photo: 'validation.photoFormat' });
    if (image.width > MAX_SIDE_PX || image.height > MAX_SIDE_PX) throw AppError.validation({ photo: 'validation.photoDimensions' });
    const photo: IPhotoMeta = {
      id: this.ids.next(),
      surfSessionId,
      mimeType,
      width: image.width,
      height: image.height,
      bytes: image.data.length,
      sha256: createHash('sha256').update(image.data).digest('hex'),
      createdAt: this.clock.now(),
    };
    const outcome = await this.photos.save({ ...photo, data: image.data }, { perSession: MAX_PHOTOS_PER_SESSION, budgetBytes: this.budgetBytes });
    if (outcome === 'session_full') throw AppError.conflict(`At most ${MAX_PHOTOS_PER_SESSION} photos per session`);
    if (outcome === 'storage_full') {
      this.logger.warn('photos.budget_reached', { budgetBytes: this.budgetBytes });
      throw AppError.photoStorageFull();
    }
    this.logger.info('photo.uploaded', { userId: actor.userId, surfSessionId, photoId: photo.id, bytes: photo.bytes, stripped: body.length - image.data.length });
    return photo;
  }
}
