/**
 * LAYER    composition root (WIRING)
 * ROLE     Builds the Express app from already-constructed dependencies: global middleware in a fixed
 *          order, /health + /ready, every feature module under /v1, then 404 and the error handler.
 *          No process concerns (no env, no listen, no DB connect) - that is server.ts - so tests can
 *          build the same app with in-memory dependencies (tests/helpers/buildTestApp.ts).
 * ORDER    [trust proxy] requestLogger -> health -> helmet -> cors -> raw body (Stripe webhook only) -> json(limit) -> cookies -> rate limit (global)
 *          -> CSRF (double submit) -> /v1/<feature> -> site-root routers (terminal, task 030) -> notFound -> errorHandler
 *          Authentication is per route (interface/middlewares/authenticateMiddleware.ts), not global.
 * RULES    app.ts does not change when a feature is added (modules/index.ts does).
 */
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import { csrfMiddleware } from './interface/middlewares/csrfMiddleware';
import { errorHandlerMiddleware } from './interface/middlewares/errorHandlerMiddleware';
import { notFoundMiddleware } from './interface/middlewares/notFoundMiddleware';
import { globalRateLimit } from './interface/middlewares/rateLimitMiddleware';
import { requestLoggerMiddleware } from './interface/middlewares/requestLoggerMiddleware';
import { createHealthRouter } from './modules/healthModule';
import { featureModules } from './modules/index';
import type { ISharedDependencies } from './modules/types';

export interface IAppOptions {
  corsOrigins: string[];
  requestBodyLimit: string;
  /** Express "trust proxy": false, true, or the number of proxy hops in front of the app (req.ip for rate limits). */
  trustProxy: boolean | number;
}

export function buildApp(deps: ISharedDependencies, options: IAppOptions): Express {
  const app = express();
  app.set('trust proxy', options.trustProxy);

  app.use(requestLoggerMiddleware({ logger: deps.logger }));
  app.use(createHealthRouter(deps));

  app.use(helmet());
  app.use(cors({ origin: options.corsOrigins, credentials: true }));
  // The Stripe signature covers the exact bytes: that one path keeps its raw body (express.json then skips it).
  app.use('/v1/webhooks/stripe', express.raw({ type: '*/*', limit: '512kb' }));
  app.use(express.json({ limit: options.requestBodyLimit }));
  app.use(cookieParser());
  app.use(globalRateLimit());
  app.use(csrfMiddleware());

  const rootRouters = [];
  for (const createModule of featureModules()) {
    const feature = createModule(deps);
    app.use(`/v1${feature.basePath}`, feature.router);
    if (feature.rootRouter) rootRouters.push(feature.rootRouter);
    deps.logger.debug('module.mounted', { name: feature.name, path: `/v1${feature.basePath}` });
  }
  // Site-root routers (task 030) come after every /v1 module, so they only see what /v1 did not answer.
  for (const router of rootRouters) app.use(router);

  app.use(notFoundMiddleware());
  app.use(errorHandlerMiddleware({ logger: deps.logger }));
  return app;
}
