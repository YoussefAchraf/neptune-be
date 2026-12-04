/**
 * LAYER    interface/presenters
 * ROLE     Photo metadata as the API returns it (task 015): no bytes, the URL the browser loads (same origin).
 */
import type { IPhotoMeta } from '../../domain/interfaces/IPhotoStore';

export function photoUrl(photoId: string): string {
  return `/v1/photos/${photoId}`;
}

export function presentPhoto(photo: IPhotoMeta): Record<string, unknown> {
  return {
    id: photo.id,
    surfSessionId: photo.surfSessionId,
    mimeType: photo.mimeType,
    width: photo.width,
    height: photo.height,
    bytes: photo.bytes,
    createdAt: photo.createdAt.toISOString(),
    url: photoUrl(photo.id),
  };
}
