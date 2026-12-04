/**
 * LAYER    use-cases/assistant
 * ROLE     The ONLY data the assistant can read: verified spots, spot forecasts, and the caller's own sessions.
 *          Each tool validates its arguments, reads through the same ports as the public API, and returns a
 *          compact, whitelisted JSON view (no ids of other users, no emails, no internal fields).
 * RULES    The user id comes from the verified access token, never from the model. Errors are returned as
 *          { error } so the model can explain them; nothing here throws to the model loop.
 */
import { z } from 'zod';
import type { Spot } from '../../domain/entities/Spot';
import type { ForecastHour } from '../../domain/entities/SpotForecast';
import type { SurfSession } from '../../domain/entities/SurfSession';
import type { IAssistantTool } from '../../domain/interfaces/IAssistantModel';
import type { ISpotReadRepository } from '../../domain/interfaces/ISpotReadRepository';
import type { ISurfSessionRepository } from '../../domain/interfaces/ISurfSessionRepository';
import type { GetSpotForecastUseCase } from '../spots/queries/GetSpotForecastUseCase';

const WORLD = { minLat: -90, minLng: -180, maxLat: 90, maxLng: 180 };
const MAX_SESSIONS_SCANNED = 500;
const MAX_SESSIONS_LISTED = 25;

export interface IAssistantLink {
  type: 'spot';
  spotId: string;
  label: string;
}

const PUBLIC_TOOLS: IAssistantTool[] = [
  {
    name: 'search_spots',
    description: 'Find Neptune surf spots by name or city (accents and case ignored). Use it to resolve a spot the user names.',
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'Spot name or city, at least 2 characters, e.g. "Hossegor"' } }, required: ['query'] },
  },
  {
    name: 'list_spots',
    description: 'List every verified Neptune spot (name, city, country, seabed, break type), optionally for one country.',
    parameters: { type: 'object', properties: { country: { type: 'string', description: 'ISO country code', enum: ['FR', 'ES', 'PT', 'GB'] } } },
  },
  {
    name: 'get_spot_forecast',
    description: 'Hourly marine and wind forecast for one spot (7 days), in the spot local time. Without "date": a 7-day daily summary plus the next 24 hours every 3 hours. With "date": every hour of that local day from 06:00 to 21:00.',
    parameters: {
      type: 'object',
      properties: {
        spot_id: { type: 'string', description: 'Spot id returned by search_spots or list_spots' },
        date: { type: 'string', description: 'Optional local day YYYY-MM-DD' },
      },
      required: ['spot_id'],
    },
  },
];

const SESSION_TOOLS: IAssistantTool[] = [
  {
    name: 'get_my_sessions',
    description: "The signed-in user's own surf sessions with statistics: totals, time in the water, sessions per spot and per month, pollution reports, products used, crowd. Optional date range and spot filter.",
    parameters: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Optional first local day YYYY-MM-DD' },
        to: { type: 'string', description: 'Optional last local day YYYY-MM-DD' },
        spot_id: { type: 'string', description: 'Optional spot id to keep only sessions at that spot' },
      },
    },
  },
];

const searchArgs = z.object({ query: z.string().trim().min(2).max(60) });
const listArgs = z.object({ country: z.enum(['FR', 'ES', 'PT', 'GB']).optional() });
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const forecastArgs = z.object({ spot_id: z.uuid(), date: day.optional() });
const sessionArgs = z.object({ from: day.optional(), to: day.optional(), spot_id: z.uuid().optional() });

function localParts(iso: Date | string, timeZone: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(iso));
  const get = (type: string): string => parts.find((part) => part.type === type)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

/** Lowercase without accents, for forgiving name matching. */
const normalize = (value: string): string => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const round1 = (value: number | null): number | null => (value === null ? null : Math.round(value * 10) / 10);

function compactHour(hour: ForecastHour, timeZone: string): Record<string, unknown> {
  const { date, time } = localParts(hour.time, timeZone);
  return {
    local: `${date} ${time}`,
    waveM: round1(hour.waveHeightM), wavePeriodS: round1(hour.wavePeriodS), waveDirDeg: hour.waveDirectionDeg,
    swellM: round1(hour.swellHeightM), swellPeriodS: round1(hour.swellPeriodS), swellDirDeg: hour.swellDirectionDeg,
    windKmh: round1(hour.windSpeedKmh), gustKmh: round1(hour.windGustsKmh), windDirDeg: hour.windDirectionDeg,
    seaLevelM: round1(hour.seaLevelHeightM), waterC: round1(hour.seaSurfaceTemperatureC),
  };
}

function stat(values: (number | null)[]): { min: number | null; max: number | null } {
  const present = values.filter((value): value is number => value !== null);
  return present.length === 0 ? { min: null, max: null } : { min: round1(Math.min(...present)), max: round1(Math.max(...present)) };
}

function spotView(spot: Spot): Record<string, unknown> {
  return { spot_id: spot.id, name: spot.name, city: spot.city, country: spot.countryCode, seabed: spot.seabed, breakType: spot.breakType };
}

export interface IAssistantTools {
  declarations: IAssistantTool[];
  run: (name: string, args: Record<string, unknown>) => Promise<unknown>;
  /** Names of the tools called so far (for logs; never their arguments). */
  calls: string[];
  /** Links for the spots the answer names (at most 4), so the UI can open them on the map. */
  linksFor: (reply: string) => IAssistantLink[];
}

export interface IAssistantToolDeps {
  spots: ISpotReadRepository;
  forecasts: GetSpotForecastUseCase;
  sessions: ISurfSessionRepository;
  userId: string | null;
  now: Date;
}

/** One tool set per answer (it remembers the spots it returned, to link them). */
export function createAssistantTools(deps: IAssistantToolDeps): IAssistantTools {
  const { spots, forecasts, sessions, userId, now: clockNow } = deps;
  const seenSpots = new Map<string, Spot>();
  const calls: string[] = [];
  /** Spots whose forecast was read: the subject of the answer, linked even if the reply spells them differently. */
  const forecastSpots = new Set<string>();

  async function run(name: string, args: Record<string, unknown>): Promise<unknown> {
    calls.push(name);
    try {
      switch (name) {
        case 'search_spots':
          return await searchSpots(args);
        case 'list_spots':
          return await listSpots(args);
        case 'get_spot_forecast':
          return await forecast(args);
        case 'get_my_sessions':
          return userId ? await mySessions(userId, args) : { error: 'The user is not signed in.' };
        default:
          return { error: `Unknown tool ${name}` };
      }
    } catch (error) {
      if (error instanceof z.ZodError) return { error: 'Invalid arguments', issues: error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`) };
      const code = (error as { code?: unknown }).code;
      if (code === 'NOT_FOUND') return { error: 'Not found' };
      if (code === 'FORECAST_UNAVAILABLE') return { error: 'Forecast temporarily unavailable for this spot' };
      throw error;
    }
  }

  function remember(spots: Spot[]): void {
    for (const spot of spots) seenSpots.set(spot.id, spot);
  }

  async function searchSpots(args: Record<string, unknown>): Promise<unknown> {
    const { query } = searchArgs.parse(args);
    let found = await spots.listVerified({ query }, 10);
    if (found.length === 0) {
      // The catalog search matches prefixes; people say "Hossegor" for a spot in "Soorts-Hossegor".
      const needle = normalize(query);
      found = (await spots.listVerified({ bounds: WORLD }, 300))
        .filter((spot) => normalize(spot.name).includes(needle) || normalize(spot.city).includes(needle))
        .slice(0, 10);
    }
    remember(found);
    return { count: found.length, spots: found.map(spotView) };
  }

  async function listSpots(args: Record<string, unknown>): Promise<unknown> {
    const { country } = listArgs.parse(args);
    const all = (await spots.listVerified({ bounds: WORLD }, 300)).filter((spot) => !country || spot.countryCode === country);
    remember(all);
    return { count: all.length, spots: all.map(spotView) };
  }

  async function forecast(args: Record<string, unknown>): Promise<unknown> {
    const { spot_id: spotId, date } = forecastArgs.parse(args);
    const spot = await spots.findVerifiedById(spotId);
    if (!spot) return { error: 'Spot not found' };
    remember([spot]);
    forecastSpots.add(spot.id);
    const { forecast, stale } = await forecasts.execute(spotId);
    const tz = spot.timezone;
    const header = { spot: `${spot.name} (${spot.city})`, timezone: tz, updatedLocal: Object.values(localParts(forecast.fetchedAt, tz)).join(' '), stale,
      units: 'waveM/swellM/seaLevelM metres, periods seconds, wind km/h, directions degrees (from), waterC Celsius' };
    if (date) {
      const hours = forecast.hours.filter((hour) => {
        const local = localParts(hour.time, tz);
        return local.date === date && local.time >= '06:00' && local.time <= '21:00';
      });
      return hours.length === 0 ? { ...header, error: `No forecast for ${date} (7 days ahead at most)` } : { ...header, hours: hours.map((hour) => compactHour(hour, tz)) };
    }
    const byDay = new Map<string, ForecastHour[]>();
    for (const hour of forecast.hours) {
      const key = localParts(hour.time, tz).date;
      byDay.set(key, [...(byDay.get(key) ?? []), hour]);
    }
    const days = [...byDay.entries()].map(([key, hours]) => ({
      date: key,
      waveM: stat(hours.map((hour) => hour.waveHeightM)),
      wavePeriodS: stat(hours.map((hour) => hour.wavePeriodS)),
      windKmh: stat(hours.map((hour) => hour.windSpeedKmh)),
      gustMaxKmh: stat(hours.map((hour) => hour.windGustsKmh)).max,
      waterC: stat(hours.map((hour) => hour.seaSurfaceTemperatureC)),
    }));
    const now = clockNow.getTime();
    const next24 = forecast.hours.filter((hour) => {
      const at = new Date(hour.time).getTime();
      return at >= now - 3_600_000 && at <= now + 24 * 3_600_000;
    }).filter((_hour, index) => index % 3 === 0);
    return { ...header, days, next24h: next24.map((hour) => compactHour(hour, tz)) };
  }

  async function mySessions(userId: string, args: Record<string, unknown>): Promise<unknown> {
    const { from, to, spot_id: spotId } = sessionArgs.parse(args);
    const all: SurfSession[] = [];
    let cursor: { id: string; startedAt: Date } | undefined;
    while (all.length < MAX_SESSIONS_SCANNED) {
      const page = await sessions.listOwned(userId, 100, cursor);
      all.push(...page);
      const last = page.at(-1)?.record;
      if (page.length < 100 || !last) break;
      cursor = { id: last.id, startedAt: last.startedAt };
    }
    const spotCache = new Map<string, Spot | null>();
    for (const id of new Set(all.map((session) => session.record.spotId))) spotCache.set(id, await spots.findVerifiedById(id));
    remember([...spotCache.values()].filter((spot): spot is Spot => spot !== null));

    const rows = all.map(({ record }) => {
      const spot = spotCache.get(record.spotId) ?? null;
      const local = localParts(record.startedAt, spot?.timezone ?? 'UTC');
      return { record, spot, local };
    }).filter(({ record, local }) => (!from || local.date >= from) && (!to || local.date <= to) && (!spotId || record.spotId === spotId));

    const count = (values: string[]): Record<string, number> => values.reduce<Record<string, number>>((acc, value) => ({ ...acc, [value]: (acc[value] ?? 0) + 1 }), {});
    const totalMinutes = rows.reduce((sum, { record }) => sum + record.durationMinutes, 0);
    const spotLabel = (spot: Spot | null): string => (spot ? `${spot.name} (${spot.city})` : 'Unlisted spot');
    return {
      filter: { from: from ?? null, to: to ?? null, spot: spotId ? spotLabel(spotCache.get(spotId) ?? null) : null },
      totals: {
        sessions: rows.length,
        minutesInWater: totalMinutes,
        averageMinutes: rows.length ? Math.round(totalMinutes / rows.length) : 0,
        firstLocalDate: rows.at(-1)?.local.date ?? null,
        lastLocalDate: rows[0]?.local.date ?? null,
      },
      sessionsPerSpot: count(rows.map(({ spot }) => spotLabel(spot))),
      sessionsPerMonth: count(rows.map(({ local }) => local.date.slice(0, 7))),
      pollutionLevels: count(rows.map(({ record }) => record.pollutionLevel)),
      pollutionTypes: count(rows.flatMap(({ record }) => record.pollutionTypes)),
      productsUsed: count(rows.flatMap(({ record }) => record.productsUsed)),
      truncatedHistory: all.length >= MAX_SESSIONS_SCANNED,
      recent: rows.slice(0, MAX_SESSIONS_LISTED).map(({ record, spot, local }) => ({
        localDate: local.date,
        localStart: local.time,
        spot: spotLabel(spot),
        durationMinutes: record.durationMinutes,
        crowd: { swimmers: record.swimmersCount, watermen: record.watermenCount, fishingBoats: record.fishingBoatsCount, leisureBoats: record.leisureBoatsCount, sailingBoats: record.sailingBoatsCount },
        productsUsed: record.productsUsed,
        pollution: { level: record.pollutionLevel, types: record.pollutionTypes },
        notes: record.notes ? record.notes.slice(0, 200) : null,
        conditions: record.forecastAtSession
          ? { waveM: round1(record.forecastAtSession.waveHeightM), wavePeriodS: round1(record.forecastAtSession.wavePeriodS), windKmh: round1(record.forecastAtSession.windSpeedKmh), waterC: round1(record.forecastAtSession.seaSurfaceTemperatureC) }
          : null,
      })),
    };
  }

  function linksFor(reply: string): IAssistantLink[] {
    const text = reply.toLowerCase();
    return [...seenSpots.values()]
      .filter((spot) => forecastSpots.has(spot.id) || text.includes(spot.name.toLowerCase()))
      .slice(0, 4)
      .map((spot) => ({ type: 'spot', spotId: spot.id, label: spot.name }));
  }

  return { declarations: userId ? [...PUBLIC_TOOLS, ...SESSION_TOOLS] : PUBLIC_TOOLS, run, calls, linksFor };
}
