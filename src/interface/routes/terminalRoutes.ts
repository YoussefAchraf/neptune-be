/**
 * LAYER    interface/routes
 * ROLE     Terminal version of the site (task 028), mounted at /v1/terminal. The frontend nginx rewrites a
 *          command-line client's request for <site>/<path> to /v1/terminal/<path>, so these paths mirror the
 *          site URLs: /, /spots, /spots/:spot, /signals, /wave, /help and POST /spots/:spot/report.
 * RULES    Form bodies (curl -d) are parsed here only, 2 kB max. Reads share one per-IP limit; reports have
 *          their own, stricter one (COMMUNITY_REPORT_RATE_LIMIT). Unknown paths and every error answer as text.
 */
import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { COMMUNITY_REPORT_RATE_LIMIT } from '../../domain/constants/communityReports';
import { AppError } from '../../domain/errors/AppError';
import type { TerminalController } from '../controllers/TerminalController';
import { validate } from '../middlewares/validateRequestMiddleware';
import { terminalQuerySchema, terminalReportBodySchema, terminalSpotParamsSchema } from '../validation/terminalSchemas';

function limiter(windowMs: number, limit: number): express.RequestHandler {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(AppError.rateLimited()),
  });
}

export function terminalRoutes(controller: TerminalController): Router {
  const router = Router();
  const reads = limiter(60_000, 60);
  const reports = limiter(COMMUNITY_REPORT_RATE_LIMIT.windowMs, COMMUNITY_REPORT_RATE_LIMIT.limit);
  const query = validate({ query: terminalQuerySchema });
  const spot = validate({ params: terminalSpotParamsSchema, query: terminalQuerySchema });

  router.get('/', reads, query, (req, res) => controller.home(req, res));
  router.get('/spots', reads, query, (req, res) => controller.spots(req, res));
  router.get('/spots/:spot', reads, spot, (req, res) => controller.spot(req, res));
  router.get('/signals', reads, query, (req, res) => controller.signals(req, res));
  router.get('/help', reads, query, (req, res) => controller.help(req, res));
  router.get('/wave', reads, query, (req, res) => controller.wave(req, res));
  router.post('/spots/:spot/report', reports, express.urlencoded({ extended: false, limit: '2kb' }),
    validate({ params: terminalSpotParamsSchema, query: terminalQuerySchema, body: terminalReportBodySchema }), (req, res) => controller.report(req, res));
  router.use(reads, (req, res) => controller.notFound(req, res));
  router.use((error: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => controller.handleError(error, req, res, next));
  return router;
}

/** A browser asks for text/html; curl and the other command-line clients do not. */
function wantsHtml(req: express.Request): boolean {
  return /text\/html/i.test(req.get('Accept') ?? '');
}

/**
 * Task 030: the terminal version at the SITE ROOT of the backend (mounted after every /v1 module), for a host
 * that cannot route by client - the frontend is a Render static site. Command-line clients get the same
 * screens as /v1/terminal/*; a browser is redirected to the matching web page (appBaseUrl), so a person and
 * the jury can both use the backend URL. Paths under /v1 are never touched (the API keeps its JSON 404).
 */
export function terminalSiteRoutes(controller: TerminalController, appBaseUrl: string): Router {
  const site = Router();
  const terminal = terminalRoutes(controller);
  site.use(async (req, res, next) => {
    if (req.path === '/v1' || req.path.startsWith('/v1/')) {
      next('router');
      return;
    }
    if (wantsHtml(req) && controller.canRedirect(req, appBaseUrl)) {
      await controller.toWeb(req, res, appBaseUrl);
      return;
    }
    terminal(req, res, next);
  });
  return site;
}
