/**
 * LAYER    modules (composition root)
 * ROLE     Spot submissions, moderation queues and moderator management (task 014).
 */
import type { FeatureModuleFactory, ISharedDependencies } from './types';
import { ModerationController } from '../interface/controllers/ModerationController';
import { authenticate } from '../interface/middlewares/authenticateMiddleware';
import { adminModeratorRoutes, moderationRoutes, spotSubmissionRoutes } from '../interface/routes/moderationRoutes';
import { AssignModeratorUseCase } from '../use-cases/moderation/commands/AssignModeratorUseCase';
import { DecideSpotUseCase } from '../use-cases/moderation/commands/DecideSpotUseCase';
import { ReviewSessionUseCase } from '../use-cases/moderation/commands/ReviewSessionUseCase';
import { SubmitSpotUseCase } from '../use-cases/moderation/commands/SubmitSpotUseCase';
import { GetModerationScopeUseCase } from '../use-cases/moderation/queries/GetModerationScopeUseCase';
import { ListModeratorsUseCase } from '../use-cases/moderation/queries/ListModeratorsUseCase';
import { ListMySpotSubmissionsUseCase } from '../use-cases/moderation/queries/ListMySpotSubmissionsUseCase';
import { ListSessionQueueUseCase } from '../use-cases/moderation/queries/ListSessionQueueUseCase';
import { ListSpotQueueUseCase } from '../use-cases/moderation/queries/ListSpotQueueUseCase';

function controllerFor(deps: ISharedDependencies): ModerationController {
  const { moderation, users } = deps.repositories;
  const { clock, ids, logger } = deps;
  return new ModerationController({
    submitSpot: new SubmitSpotUseCase(moderation, ids, clock, logger),
    mySubmissions: new ListMySpotSubmissionsUseCase(moderation),
    scope: new GetModerationScopeUseCase(moderation),
    spotQueue: new ListSpotQueueUseCase(moderation),
    sessionQueue: new ListSessionQueueUseCase(moderation),
    decideSpot: new DecideSpotUseCase(moderation, clock, logger),
    reviewSession: new ReviewSessionUseCase(moderation, logger),
    listModerators: new ListModeratorsUseCase(moderation),
    assignModerator: new AssignModeratorUseCase(users, moderation, clock, logger),
  });
}

export const createSpotSubmissionModule: FeatureModuleFactory = (deps) => ({
  name: 'spot-submissions',
  basePath: '/spots',
  router: spotSubmissionRoutes(controllerFor(deps), authenticate({ accessTokens: deps.accessTokens })),
});

export const createModerationModule: FeatureModuleFactory = (deps) => ({
  name: 'moderation',
  basePath: '/moderation',
  router: moderationRoutes(controllerFor(deps), authenticate({ accessTokens: deps.accessTokens })),
});

export const createAdminModeratorsModule: FeatureModuleFactory = (deps) => ({
  name: 'admin-moderators',
  basePath: '/admin/moderators',
  router: adminModeratorRoutes(controllerFor(deps), authenticate({ accessTokens: deps.accessTokens })),
});
