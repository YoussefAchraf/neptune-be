/**
 * LAYER    interface/controllers
 * ROLE     The terminal version of Neptune (task 028): the site answers curl with text on 80 columns instead of
 *          the web app. The frontend nginx sends command-line clients here (/v1/terminal/<path>); every screen
 *          reads the SAME use cases as the JSON API (spots, forecast, water-quality signal), and the report
 *          command writes through the same signal, so its effect shows on the web map and spot page too.
 * RULES    text/plain; charset=utf-8, never HTML. No authentication, public aggregates only. Every answer well
 *          under 10 s: the forecast is skipped after FORECAST_BUDGET_MS (the screen says so), the animation
 *          lasts about 4.5 s. Errors are text screens too (handleError, mounted last on the router).
 */
import type { NextFunction, Request, Response } from 'express';
import { COMMUNITY_REPORT_RETENTION_DAYS } from '../../domain/constants/communityReports';
import type { ISpotForecast } from '../../domain/entities/SpotForecast';
import { AppError } from '../../domain/errors/AppError';
import { ERROR_CODES } from '../../domain/errors/errorCodes';
import type { IClock } from '../../domain/interfaces/IClock';
import type { ILogger } from '../../domain/interfaces/ILogger';
import type { SubmitCommunityReportUseCase } from '../../use-cases/spots/commands/SubmitCommunityReportUseCase';
import type { GetSpotForecastUseCase } from '../../use-cases/spots/queries/GetSpotForecastUseCase';
import type { GetSpotSignalUseCase } from '../../use-cases/spots/queries/GetSpotSignalUseCase';
import type { ListSpotSignalsUseCase } from '../../use-cases/spots/queries/ListSpotSignalsUseCase';
import type { ListSpotsUseCase } from '../../use-cases/spots/queries/ListSpotsUseCase';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import { Painter } from '../presenters/terminal/ansi';
import { findSpot, indexSpots } from '../presenters/terminal/spotIndex';
import type { ISpotEntry } from '../presenters/terminal/spotIndex';
import { errorScreen, helpScreen, homeScreen, reportedScreen, signalsScreen, spotScreen, spotsScreen } from '../presenters/terminal/terminalScreens';
import type { IRecentEntry, ITerminalContext } from '../presenters/terminal/terminalScreens';
import { translator } from '../presenters/terminal/terminalText';
import type { TerminalLang } from '../presenters/terminal/terminalText';
import { WAVE_FRAMES, WAVE_FRAME_MS, WAVE_ROWS, waveFrame } from '../presenters/terminal/terminalWave';
import { terminalQuerySchema } from '../validation/terminalSchemas';
import type { TerminalQuery, TerminalReportBody, TerminalSpotParams } from '../validation/terminalSchemas';

export const FORECAST_BUDGET_MS = 4_000;
/** The whole verified catalog is small (tens of spots); this bounds it anyway. */
const CATALOG_LIMIT = 500;
const ESC = '\u001b[';

export interface ITerminalUseCases {
  listSpots: ListSpotsUseCase;
  getForecast: GetSpotForecastUseCase;
  getSignal: GetSpotSignalUseCase;
  listSignals: ListSpotSignalsUseCase;
  submitReport: SubmitCommunityReportUseCase;
}

function siteHost(req: Request): string {
  const raw = (req.get('X-Forwarded-Host') ?? req.get('Host') ?? '').split(',')[0]?.trim() ?? '';
  return /^[A-Za-z0-9.-]{1,100}(:\d{1,5})?$/.test(raw) ? raw : 'neptune';
}

function language(req: Request, query: TerminalQuery | undefined): TerminalLang {
  if (query?.lang) return query.lang;
  return /^en\b/i.test(req.get('Accept-Language') ?? '') ? 'en' : 'fr';
}

async function withinBudget<T>(work: Promise<T>, ms: number): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  try {
    return await Promise.race([work.catch(() => null), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export class TerminalController {
  constructor(private readonly useCases: ITerminalUseCases, private readonly clock: IClock, private readonly logger: ILogger) {}

  async home(req: Request, res: Response): Promise<void> {
    const [entries, signals] = await Promise.all([this.catalog(), this.useCases.listSignals.execute()]);
    const known = new Set(entries.map((entry) => entry.spot.id));
    this.send(res, 200, homeScreen(this.context(req, res), { spots: entries.length, alerts: signals.items.filter((item) => known.has(item.spotId)).length }));
  }

  async spots(req: Request, res: Response): Promise<void> {
    const [entries, signals] = await Promise.all([this.catalog(), this.useCases.listSignals.execute()]);
    this.send(res, 200, spotsScreen(this.context(req, res), entries, new Map(signals.items.map((item) => [item.spotId, item.reports]))));
  }

  async spot(req: Request, res: Response): Promise<void> {
    const entry = await this.resolveSpot(res);
    const [forecast, signal] = await Promise.all([
      withinBudget<{ forecast: ISpotForecast; stale: boolean }>(this.useCases.getForecast.execute(entry.spot.id), FORECAST_BUDGET_MS),
      this.useCases.getSignal.execute(entry.spot.id),
    ]);
    this.send(res, 200, spotScreen(this.context(req, res), entry, forecast, signal));
  }

  async signals(req: Request, res: Response): Promise<void> {
    const [entries, signals] = await Promise.all([this.catalog(), this.useCases.listSignals.execute()]);
    const byId = new Map(entries.map((entry) => [entry.spot.id, entry]));
    const rows: IRecentEntry[] = signals.items.flatMap((item) => {
      const entry = byId.get(item.spotId);
      return entry ? [{ entry, reports: item.reports, latestAt: item.latestAt }] : [];
    });
    this.send(res, 200, signalsScreen(this.context(req, res), rows, signals.recentHours));
  }

  async help(req: Request, res: Response): Promise<void> {
    const entries = await this.catalog();
    this.send(res, 200, helpScreen(this.context(req, res), entries[0]?.slug ?? '1'));
  }

  /** POST /spots/:spot/report - anonymous quick pollution report (the state-changing action). */
  async report(req: Request, res: Response): Promise<void> {
    const entry = await this.resolveSpot(res);
    const { types } = validatedInput<TerminalReportBody>(res, 'body');
    const report = await this.useCases.submitReport.execute({ spotId: entry.spot.id, types, source: 'terminal' });
    this.logger.info('terminal.report_created', { spotId: entry.spot.id, types: report.types.join(',') });
    const signal = await this.useCases.getSignal.execute(entry.spot.id);
    this.send(res, 201, reportedScreen(this.context(req, res), entry, report, signal, COMMUNITY_REPORT_RETENTION_DAYS));
  }

  /** GET /wave - streams about 4.5 s of animation, redrawn in place; a single still frame without colors. */
  async wave(req: Request, res: Response): Promise<void> {
    const ctx = this.context(req, res);
    const title = `\n  ${ctx.p.paint(ctx.i18n.t('waveTitle'), 'bold', 'cyan')}\n\n`;
    const done = `\n  ${ctx.p.paint(ctx.i18n.t('waveDone', { host: ctx.host }), 'gray')}\n\n`;
    this.prepare(res, 200).set('X-Accel-Buffering', 'no');
    if (!ctx.p.enabled) {
      res.end(`${title}${waveFrame(ctx.p, 0).join('\n')}\n${done}`);
      return;
    }
    let closed = false;
    res.on('close', () => {
      closed = true;
    });
    res.write(`${ESC}?25l${title}`);
    for (let frame = 0; frame < WAVE_FRAMES && !closed; frame += 1) {
      const lines = waveFrame(ctx.p, frame);
      res.write(`${frame === 0 ? '' : `${ESC}${WAVE_ROWS}A`}${lines.map((line) => `${ESC}2K${line}`).join('\n')}\n`);
      await sleep(WAVE_FRAME_MS);
    }
    res.end(`${done}${ESC}?25h`);
  }

  /**
   * Task 030: false while APP_BASE_URL still points at a local address but the request came from elsewhere
   * (production not configured): the browser then gets the text screen rather than a broken redirect.
   */
  canRedirect(req: Request, appBaseUrl: string): boolean {
    const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i;
    if (!local.test(appBaseUrl) || /^(localhost|127\.0\.0\.1)(:|$)/i.test(siteHost(req))) return true;
    this.logger.warn('terminal.app_base_url_local', { appBaseUrl });
    return false;
  }

  /** Task 030: a browser on the backend URL goes to the matching web page (a spot by number or slug included). */
  async toWeb(req: Request, res: Response, appBaseUrl: string): Promise<void> {
    const [section, key] = req.path.split('/').filter(Boolean).map((part) => decodeURIComponent(part));
    let target = '/';
    if (section === 'spots' && key) {
      const entry = findSpot(await this.catalog(), key);
      target = entry ? `/spots/${entry.spot.id}` : '/map';
    } else if (section === 'spots' || section === 'signals') {
      target = '/map';
    }
    res.set('Vary', 'Accept, User-Agent').redirect(302, `${appBaseUrl}${target}`);
  }

  notFound(req: Request, res: Response): void {
    const ctx = this.context(req, res);
    this.send(res, 404, errorScreen(ctx, ctx.i18n.t('notFound'), `curl -sL ${ctx.host}/help`));
  }

  /** Error middleware of the terminal router: every failure is a text screen with its HTTP status. */
  handleError(error: unknown, req: Request, res: Response, _next: NextFunction): void {
    const ctx = this.context(req, res);
    if (res.headersSent) {
      res.end();
      return;
    }
    if (error instanceof AppError && error.code === ERROR_CODES.NOT_FOUND) {
      // Route params are not visible in a router-level error handler: the validated ones are.
      const key = validatedInput<TerminalSpotParams | undefined>(res, 'params')?.spot ?? '';
      this.send(res, 404, errorScreen(ctx, key ? ctx.i18n.t('spotNotFound', { spot: key.slice(0, 40) }) : ctx.i18n.t('notFound'), ctx.i18n.t('spotNotFoundHint', { host: ctx.host })));
      return;
    }
    if (error instanceof AppError && error.code === ERROR_CODES.VALIDATION_FAILED) {
      this.send(res, 422, errorScreen(ctx, ctx.i18n.t('invalidType'), ctx.i18n.t('reportTypes')));
      return;
    }
    if (error instanceof AppError && error.code === ERROR_CODES.RATE_LIMITED) {
      this.send(res, 429, errorScreen(ctx, ctx.i18n.t('rateLimited')));
      return;
    }
    this.logger.error('terminal.failed', { path: req.path, error: error instanceof Error ? { name: error.name, message: error.message } : String(error) });
    this.send(res, 500, errorScreen(ctx, ctx.i18n.t('serverError')));
  }

  private async catalog(): Promise<ISpotEntry[]> {
    const { items } = await this.useCases.listSpots.execute({ query: '' }, CATALOG_LIMIT);
    return indexSpots(items);
  }

  private async resolveSpot(res: Response): Promise<ISpotEntry> {
    const { spot } = validatedInput<TerminalSpotParams>(res, 'params');
    const entry = findSpot(await this.catalog(), spot);
    if (!entry) throw AppError.notFound('Spot');
    return entry;
  }

  private context(req: Request, res: Response): ITerminalContext {
    // Error screens run before or without validation: the raw query is parsed again (lenient schema).
    const query = validatedInput<TerminalQuery | undefined>(res, 'query') ?? terminalQuerySchema.safeParse(req.query).data;
    const color = query?.color === undefined || ['1', 'true', 'yes'].includes(query.color);
    return { p: new Painter(color), i18n: translator(language(req, query)), host: siteHost(req), now: this.clock.now() };
  }

  private prepare(res: Response, status: number): Response {
    return res.status(status).type('text/plain; charset=utf-8').set({ 'Cache-Control': 'no-store', Vary: 'Accept, User-Agent, Accept-Language' });
  }

  private send(res: Response, status: number, body: string): void {
    this.prepare(res, status).send(body);
  }
}
