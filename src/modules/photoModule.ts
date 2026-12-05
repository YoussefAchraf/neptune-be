/**
 * LAYER    modules (composition root)
 * ROLE     Pollution photos (task 015, ADR 0010): upload / list under /surf-sessions, read / delete under /photos.
 */
import type { FeatureModuleFactory, ISharedDependencies } from './types';
import { PhotoController } from '../interface/controllers/PhotoController';
import { authenticate } from '../interface/middlewares/authenticateMiddleware';
import { photoRoutes, sessionPhotoRoutes } from '../interface/routes/photoRoutes';
import { DeletePhotoUseCase } from '../use-cases/photos/commands/DeletePhotoUseCase';
import { UploadPhotoUseCase } from '../use-cases/photos/commands/UploadPhotoUseCase';
import { ListSessionPhotosUseCase } from '../use-cases/photos/queries/ListSessionPhotosUseCase';
import { ReadPhotoUseCase } from '../use-cases/photos/queries/ReadPhotoUseCase';

function controllerFor(deps: ISharedDependencies): PhotoController {
  const { photos, surfSessions, moderation } = deps.repositories;
  return new PhotoController({
    upload: new UploadPhotoUseCase(surfSessions, photos, deps.ids, deps.clock, deps.logger, deps.photoBudgetBytes),
    list: new ListSessionPhotosUseCase(surfSessions, moderation, photos),
    read: new ReadPhotoUseCase(photos, moderation),
    remove: new DeletePhotoUseCase(photos, deps.logger),
  });
}

export const createSessionPhotoModule: FeatureModuleFactory = (deps) => ({
  name: 'session-photos',
  basePath: '/surf-sessions',
  router: sessionPhotoRoutes(controllerFor(deps), authenticate({ accessTokens: deps.accessTokens })),
});

export const createPhotoModule: FeatureModuleFactory = (deps) => ({
  name: 'photos',
  basePath: '/photos',
  router: photoRoutes(controllerFor(deps), authenticate({ accessTokens: deps.accessTokens })),
});
