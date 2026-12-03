/**
 * LAYER    modules
 * ROLE     Wires the admin export endpoint: use case -> controller -> routes.
 */
import type { FeatureModuleFactory } from './types';
import { ExportController } from '../interface/controllers/ExportController';
import { authenticate } from '../interface/middlewares/authenticateMiddleware';
import { exportRoutes } from '../interface/routes/exportRoutes';
import { ExportSessionsUseCase } from '../use-cases/exports/queries/ExportSessionsUseCase';

export const createExportModule: FeatureModuleFactory = ({ repositories, ids, accessTokens }) => ({
  name: 'exports',
  basePath: '/admin/exports',
  router: exportRoutes(new ExportController(new ExportSessionsUseCase(repositories.exports, ids)), authenticate({ accessTokens })),
});
