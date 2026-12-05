/**
 * LAYER    interface/controllers
 * ROLE     Pollution photos over HTTP (task 015, ADR 0010): raw image upload, session photo list, the image
 *          itself (private cache, ETag = sha256, 304 on If-None-Match, nosniff, inline) and deletion.
 */
import type { Request, Response } from 'express';
import { AppError } from '../../domain/errors/AppError';
import { PHOTO_MIME_TYPES } from '../../domain/services/imageInspection';
import type { PhotoMimeType } from '../../domain/services/imageInspection';
import type { DeletePhotoUseCase } from '../../use-cases/photos/commands/DeletePhotoUseCase';
import type { UploadPhotoUseCase } from '../../use-cases/photos/commands/UploadPhotoUseCase';
import type { ListSessionPhotosUseCase } from '../../use-cases/photos/queries/ListSessionPhotosUseCase';
import type { ReadPhotoUseCase } from '../../use-cases/photos/queries/ReadPhotoUseCase';
import { authenticatedUser } from '../middlewares/authenticateMiddleware';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import { presentPhoto } from '../presenters/PhotoPresenter';
import type { PhotoParams, SessionPhotosParams } from '../validation/photoSchemas';

export interface IPhotoUseCases {
  upload: UploadPhotoUseCase;
  list: ListSessionPhotosUseCase;
  read: ReadPhotoUseCase;
  remove: DeletePhotoUseCase;
}

/**
 * The declared image type and the raw body, checked once: only a non-empty Buffer (express.raw) goes further,
 * never a string, array or object a client could smuggle through another parser.
 */
function uploadedImage(req: Request): { mimeType: PhotoMimeType; body: Buffer } {
  const type = (req.get('Content-Type') ?? '').split(';')[0]?.trim().toLowerCase();
  const mimeType = PHOTO_MIME_TYPES.find((value) => value === type);
  const body: unknown = req.body;
  // Explicit string / array refusal first (the shapes a query-string or JSON parser could produce), then Buffer.
  if (!mimeType || typeof body === 'string' || Array.isArray(body) || !(body instanceof Buffer) || body.length === 0) {
    throw AppError.validation({ photo: 'validation.photoType' });
  }
  // A fresh view over the same bytes (no copy): what reaches the parsers is our Buffer, not the request value.
  return { mimeType, body: Buffer.from(body.buffer, body.byteOffset, body.length) };
}

export class PhotoController {
  constructor(private readonly useCases: IPhotoUseCases) {}

  async upload(req: Request, res: Response): Promise<void> {
    const { id } = validatedInput<SessionPhotosParams>(res, 'params');
    const { mimeType, body } = uploadedImage(req);
    const photo = await this.useCases.upload.execute(authenticatedUser(res), id, mimeType, body);
    res.status(201).json({ photo: presentPhoto(photo) });
  }

  async list(_req: Request, res: Response): Promise<void> {
    const { id } = validatedInput<SessionPhotosParams>(res, 'params');
    const photos = await this.useCases.list.execute(authenticatedUser(res), id);
    res.set('Cache-Control', 'no-store').json({ items: photos.map(presentPhoto) });
  }

  async read(req: Request, res: Response): Promise<void> {
    const { photoId } = validatedInput<PhotoParams>(res, 'params');
    const { photo, data } = await this.useCases.read.execute(authenticatedUser(res), photoId);
    const etag = `"${photo.sha256}"`;
    res.set({ 'Cache-Control': 'private, max-age=86400, immutable', ETag: etag, 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' });
    if (req.get('If-None-Match') === etag) {
      res.status(304).end();
      return;
    }
    res.type(photo.mimeType).send(data);
  }

  async remove(_req: Request, res: Response): Promise<void> {
    const { photoId } = validatedInput<PhotoParams>(res, 'params');
    await this.useCases.remove.execute(authenticatedUser(res), photoId);
    res.status(204).end();
  }
}
