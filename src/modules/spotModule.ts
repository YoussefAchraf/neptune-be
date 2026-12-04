/**
 * LAYER    modules (composition root)
 * ROLE     Composes the public spot catalog, forecasts and water-quality signals (task 021).
 */
import type { FeatureModuleFactory } from './types';
import { SpotController } from '../interface/controllers/SpotController';
import { spotRoutes } from '../interface/routes/spotRoutes';
import { GetSpotForecastUseCase } from '../use-cases/spots/queries/GetSpotForecastUseCase';
import { GetSpotSignalUseCase } from '../use-cases/spots/queries/GetSpotSignalUseCase';
import { GetSpotUseCase } from '../use-cases/spots/queries/GetSpotUseCase';
import { ListSpotSignalsUseCase } from '../use-cases/spots/queries/ListSpotSignalsUseCase';
import { ListSpotsUseCase } from '../use-cases/spots/queries/ListSpotsUseCase';


export const createSpotModule: FeatureModuleFactory = ({ repositories, forecastProvider, clock, features }) => ({
  name: 'spots',
  basePath: '/spots',
  router: spotRoutes(new SpotController(new ListSpotsUseCase(repositories.spotReads), new GetSpotUseCase(repositories.spotReads),
    new GetSpotForecastUseCase(repositories.spotReads, repositories.spotForecasts, forecastProvider, clock),
    new GetSpotSignalUseCase(repositories.spotReads, repositories.spotSignals, clock, features.health),
    new ListSpotSignalsUseCase(repositories.spotSignals, clock))),
});
