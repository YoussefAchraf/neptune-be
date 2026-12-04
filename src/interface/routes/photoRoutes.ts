/**
 * LAYER    interface/routes
 * ROLE     Pollution photo routers (task 015, contracts/openapi/photos.yaml):
 *            /surf-sessions/:id/photos   POST raw image (image/webp | image/jpeg, <= 300 kB), GET metadata list
 *            /photos/:photoId            GET the image, DELETE (owner)
 * RULES    The raw parser is mounted on the upload route only (the global JSON parser ignores image bodies); a
 *          larger body -> 413 PAYLOAD_TOO_LARGE (error handler). Limiters are created here; CSRF is global.
 */
import express, { Router } from 'express';
import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../domain/errors/AppError';
import { PHOTO_MIME_TYPES } from '../../domain/services/imageInspection';
import type { PhotoController } from '../controllers/PhotoController';
import { validate } from '../middlewares/validateRequestMiddleware';
import { emptyPhotoQuerySchema, photoParamsSchema, sessionPhotosParamsSchema } from '../validation/photoSchemas';

export const PHOTO_UPLOAD_LIMIT = '300kb';

const limiter = (windowMs: number, max: number): RequestHandler => rateLimit({
  windowMs, limit: max, standardHeaders: 'draft-7', legacyHeaders: false, handler: (_req, _res, next) => next(AppError.rateLimited()),
});

export function sessionPhotoRoutes(controller: PhotoController, authenticate: RequestHandler): Router {
  const router = Router();
  const uploads = limiter(60 * 60_000, 30);
  router.post('/:id/photos', uploads, authenticate, express.raw({ type: [...PHOTO_MIME_TYPES], limit: PHOTO_UPLOAD_LIMIT }),
    validate({ params: sessionPhotosParamsSchema }), (req, res) => controller.upload(req, res));
  router.get('/:id/photos', limiter(60_000, 120), authenticate, validate({ params: sessionPhotosParamsSchema, query: emptyPhotoQuerySchema }), (req, res) =>
    controller.list(req, res),
  );
  return router;
}

export function photoRoutes(controller: PhotoController, authenticate: RequestHandler): Router {
  const router = Router();
  router.get('/:photoId', limiter(60_000, 300), authenticate, validate({ params: photoParamsSchema, query: emptyPhotoQuerySchema }), (req, res) =>
    controller.read(req, res),
  );
  router.delete('/:photoId', limiter(60_000, 60), authenticate, validate({ params: photoParamsSchema }), (req, res) => controller.remove(req, res));
  return router;
}
