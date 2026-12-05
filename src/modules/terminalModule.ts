/**
 * LAYER    modules (composition root)
 * ROLE     Terminal version of the site (task 028): text screens for curl over the spot catalog, forecasts and
 *          water-quality signal, plus the anonymous community pollution report.
 */
import type { FeatureModuleFactory } from './types';
import { TerminalController } from '../interface/controllers/TerminalController';
import { terminalRoutes } from '../interface/routes/terminalRoutes';
import { SubmitCommunityReportUseCase } from '../use-cases/spots/commands/SubmitCommunityReportUseCase';
import { GetSpotForecastUseCase } from '../use-cases/spots/queries/GetSpotForecastUseCase';
import { GetSpotSignalUseCase } from '../use-cases/spots/queries/GetSpotSignalUseCase';
import { ListSpotSignalsUseCase } from '../use-cases/spots/queries/ListSpotSignalsUseCase';
import { ListSpotsUseCase } from '../use-cases/spots/queries/ListSpotsUseCase';

export const createTerminalModule: FeatureModuleFactory = ({ repositories, forecastProvider, clock, ids, features, logger }) => ({
  name: 'terminal',
  basePath: '/terminal',
  router: terminalRoutes(new TerminalController({
    listSpots: new ListSpotsUseCase(repositories.spotReads),
    getForecast: new GetSpotForecastUseCase(repositories.spotReads, repositories.spotForecasts, forecastProvider, clock),
    getSignal: new GetSpotSignalUseCase(repositories.spotReads, repositories.spotSignals, clock, features.health),
    listSignals: new ListSpotSignalsUseCase(repositories.spotSignals, clock),
    submitReport: new SubmitCommunityReportUseCase(repositories.spotReads, repositories.spotSignals, ids, clock),
  }, clock, logger)),
});
