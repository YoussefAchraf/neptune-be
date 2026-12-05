/**
 * LAYER    modules
 * ROLE     Surf sessions API.
 */
import type { FeatureModuleFactory } from './types';
import { SurfSessionController } from '../interface/controllers/SurfSessionController';
import { authenticate } from '../interface/middlewares/authenticateMiddleware';
import { surfSessionRoutes } from '../interface/routes/surfSessionRoutes';
import { CreateSessionUseCase } from '../use-cases/surf-sessions/commands/CreateSessionUseCase';
import { UpdateSessionUseCase } from '../use-cases/surf-sessions/commands/UpdateSessionUseCase';
import { GetLogbookSummaryUseCase } from '../use-cases/surf-sessions/queries/GetLogbookSummaryUseCase';
import { GetSessionUseCase } from '../use-cases/surf-sessions/queries/GetSessionUseCase';
import { ListSessionsUseCase } from '../use-cases/surf-sessions/queries/ListSessionsUseCase';

export const createSurfSessionModule: FeatureModuleFactory = ({ repositories, clock, ids, accessTokens }) => {
  const { surfSessions, spotForecasts, spotReads } = repositories;
  const controller = new SurfSessionController(new CreateSessionUseCase(surfSessions, spotReads, spotForecasts, ids, clock),
    new ListSessionsUseCase(surfSessions), new GetSessionUseCase(surfSessions), new UpdateSessionUseCase(surfSessions, spotReads, clock, repositories.photos),
    new GetLogbookSummaryUseCase(surfSessions, clock));
  return { name: 'surf-sessions', basePath: '/surf-sessions', router: surfSessionRoutes(controller, authenticate({ accessTokens })) };
};
