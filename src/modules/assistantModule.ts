/**
 * LAYER    modules (composition root)
 * ROLE     In-app assistant (task 020). Always mounted: without a configured model, GET reports enabled=false
 *          and chat answers 503 ASSISTANT_UNAVAILABLE.
 */
import type { FeatureModuleFactory } from './types';
import { AssistantController } from '../interface/controllers/AssistantController';
import { identifyIfPresent } from '../interface/middlewares/authenticateMiddleware';
import { assistantRoutes } from '../interface/routes/assistantRoutes';
import { AskAssistantUseCase } from '../use-cases/assistant/commands/AskAssistantUseCase';
import { GetSpotForecastUseCase } from '../use-cases/spots/queries/GetSpotForecastUseCase';

export const createAssistantModule: FeatureModuleFactory = ({ repositories, forecastProvider, clock, logger, accessTokens, assistantModel }) => {
  const forecasts = new GetSpotForecastUseCase(repositories.spotReads, repositories.spotForecasts, forecastProvider, clock);
  const ask = new AskAssistantUseCase(assistantModel, repositories.spotReads, forecasts, repositories.surfSessions, clock, logger);
  return { name: 'assistant', basePath: '/assistant', router: assistantRoutes(new AssistantController(ask), identifyIfPresent({ accessTokens })) };
};
