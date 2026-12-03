/**
 * LAYER    modules (composition root)
 * ROLE     Composes the public spot catalog.
 */
import type { FeatureModuleFactory } from './types';
import { SpotController } from '../interface/controllers/SpotController';
import { spotRoutes } from '../interface/routes/spotRoutes';
import { GetSpotForecastUseCase } from '../use-cases/spots/queries/GetSpotForecastUseCase';
import { GetSpotUseCase } from '../use-cases/spots/queries/GetSpotUseCase';
import { ListSpotsUseCase } from '../use-cases/spots/queries/ListSpotsUseCase';


export const createSpotModule: FeatureModuleFactory = ({ repositories, forecastProvider, clock }) => ({
  name: 'spots',
  basePath: '/spots',
  router: spotRoutes(new SpotController(new ListSpotsUseCase(repositories.spotReads), new GetSpotUseCase(repositories.spotReads),
    new GetSpotForecastUseCase(repositories.spotReads, repositories.spotForecasts, forecastProvider, clock))),
});
