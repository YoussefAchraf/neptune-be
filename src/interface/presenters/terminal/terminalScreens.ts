/**
 * LAYER    interface/presenters/terminal
 * ROLE     The screens of the terminal version (task 028): home, spot list, one spot (forecast + water
 *          quality), alerts, report receipt, help and errors. Same data as the web app, laid out as text on
 *          80 columns, ANSI colors optional. Pure: data in, text out.
 * RULES    No HTML ever. Every line fits WIDTH visible columns (unit test), except a command line when the
 *          site host itself is very long. The fixed screens carry the meaning; color only adds to it
 *          (a reader without color still sees the words "all clear" / "3 reports").
 */
import { GLYPH, OCEAN, WIDTH, bar, box, padEnd, padStart, rule, truncate, visibleWidth, wrap } from './ansi';
import type { Painter, Tone } from './ansi';
import type { ISpotEntry } from './spotIndex';
import { compassPoint, dailyOutlook, formatNumber, nextHours, waveHeight, zoned } from './terminalForecast';
import type { ITranslator } from './terminalText';
import type { ISpotForecast } from '../../../domain/entities/SpotForecast';
import type { ICommunityReport } from '../../../domain/interfaces/ISpotSignalRepository';
import type { ISpotSignal } from '../../../use-cases/spots/queries/GetSpotSignalUseCase';

export interface ITerminalContext {
  p: Painter;
  i18n: ITranslator;
  /** Site host as the caller typed it (no scheme), used in the example commands. */
  host: string;
  now: Date;
}

export interface IRecentEntry {
  entry: ISpotEntry;
  reports: number;
  latestAt: Date;
}

const LOGO = [
  ' _   _            _',
  '| \\ | | ___ _ __ | |_ _   _ _ __   ___',
  "|  \\| |/ _ \\ '_ \\| __| | | | '_ \\ / _ \\",
  '| |\\  |  __/ |_) | |_| |_| | | | |  __/',
  '|_| \\_|\\___| .__/ \\__|\\__,_|_| |_|\\___|',
  '           |_|',
];

const WAVE_PATTERN = ".-'~'-._";

function screen(lines: string[]): string {
  return `${lines.join('\n')}\n`;
}

function waveLine(ctx: ITerminalContext, width = WIDTH - 4, shift = 0): string {
  // One escape per run of the same shade, not one per character.
  const runs: { shade: number; text: string }[] = [];
  for (let column = 0; column < width; column += 1) {
    const char = WAVE_PATTERN[(column + shift) % WAVE_PATTERN.length] ?? '~';
    const shade = OCEAN[Math.floor((column / width) * (OCEAN.length - 1))] ?? 39;
    const last = runs[runs.length - 1];
    if (last?.shade === shade) last.text += char;
    else runs.push({ shade, text: char });
  }
  return `  ${runs.map((run) => ctx.p.color(run.text, run.shade)).join('')}`;
}

function header(ctx: ITerminalContext, title: string, right: string): string[] {
  const brand = `${ctx.p.paint(GLYPH.wave, 'cyan')} ${ctx.p.paint('NEPTUNE', 'bold', 'cyan')} ${ctx.p.paint(GLYPH.wave, 'cyan')}`;
  const left = `${brand}  ${ctx.p.paint(title, 'bold', 'white')}`;
  const inner = WIDTH - 6;
  const space = Math.max(1, inner - (13 + [...title].length) - [...right].length);
  return ['', ...box(ctx.p, [`${left}${' '.repeat(space)}${ctx.p.paint(right, 'gray')}`]), ''];
}

function footer(ctx: ITerminalContext): string[] {
  return ['', `  ${ctx.p.paint(truncate(`curl -sL ${ctx.host}/help  ${GLYPH.mid}  ?lang=${ctx.i18n.lang === 'fr' ? 'en' : 'fr'}  ${GLYPH.mid}  ?color=0`, WIDTH - 2), 'gray')}`, ''];
}

/** A colored note indented under a section, wrapped to the screen width. */
function notice(ctx: ITerminalContext, text: string, tone: Tone): string[] {
  return wrap(text, WIDTH - 3).map((line) => `   ${ctx.p.paint(line, tone)}`);
}

function hint(ctx: ITerminalContext, text: string): string[] {
  return wrap(text, WIDTH - 4).map((line) => `  ${ctx.p.paint(line, 'gray')}`);
}

function ago(ctx: ITerminalContext, at: Date): string {
  const minutes = Math.max(0, Math.round((ctx.now.getTime() - at.getTime()) / 60_000));
  if (minutes < 1) return ctx.i18n.t('justNow');
  if (minutes < 60) return ctx.i18n.t('ago_minutes', { count: minutes });
  if (minutes < 48 * 60) return ctx.i18n.t('ago_hours', { count: Math.round(minutes / 60) });
  return ctx.i18n.t('ago_days', { count: Math.round(minutes / 1440) });
}

/** Water status of a spot: a colored dot and words (the words carry the meaning without color). */
function waterStatus(ctx: ITerminalContext, reports: number): string {
  if (reports === 0) return `${ctx.p.paint(GLYPH.dot, 'green')} ${ctx.i18n.t('waterClear')}`;
  const tone: Tone = reports >= 3 ? 'red' : 'yellow';
  return `${ctx.p.paint(GLYPH.dot, tone)} ${ctx.p.paint(ctx.i18n.plural('waterReports', reports), tone, 'bold')}`;
}

function command(ctx: ITerminalContext, path: string, description: string): string {
  return `   ${ctx.p.paint(padEnd(path, 18), 'cyan', 'bold')} ${ctx.p.paint(GLYPH.arrow, 'gray')} ${truncate(description, WIDTH - 25)}`;
}

/** The report command, split with a shell line continuation when it does not fit (still copy-pastable). */
function reportCommand(ctx: ITerminalContext, slug: string): string[] {
  const head = `   ${ctx.p.paint('curl -sL -d', 'gray')} ${ctx.p.paint('"type=debris"', 'yellow')}`;
  const url = ctx.p.paint(`${ctx.host}/spots/${slug}/report`, 'cyan', 'bold');
  const oneLine = `${head} ${url}`;
  return visibleWidth(oneLine) <= WIDTH ? [oneLine] : [`${head} \\`, `     ${url}`];
}

export function homeScreen(ctx: ITerminalContext, live: { spots: number; alerts: number }): string {
  const { p, i18n } = ctx;
  const logo = LOGO.map((line, index) => `  ${p.color(line, OCEAN[Math.min(OCEAN.length - 1, 4 + index * 2)] ?? 39, true)}`);
  return screen([
    '',
    ...logo,
    waveLine(ctx),
    '',
    `  ${p.paint(i18n.t('tagline'), 'bold', 'white')}`,
    ...[i18n.t('pitch1'), i18n.t('pitch2'), i18n.t('pitch3')].map((line) => `  ${p.paint(GLYPH.mid, 'cyan')} ${truncate(line, WIDTH - 4)}`),
    '',
    rule(p, i18n.t('commands'), i18n.t('commandsHint', { host: ctx.host })),
    command(ctx, '/', i18n.t('cmdHome')),
    command(ctx, '/spots', i18n.t('cmdSpots')),
    command(ctx, `/spots/${i18n.t('spotArg')}`, i18n.t('cmdSpot')),
    command(ctx, '/signals', i18n.t('cmdSignals')),
    command(ctx, '/wave', i18n.t('cmdWave')),
    command(ctx, '/help', i18n.t('cmdHelp')),
    '',
    rule(p, i18n.t('act')),
    `   ${i18n.t('actHint')}`,
    ...reportCommand(ctx, i18n.t('spotArg')),
    '',
    rule(p, i18n.t('live')),
    `   ${p.paint(GLYPH.dot, live.alerts > 0 ? 'yellow' : 'green')} ${i18n.t('liveLine', { spots: live.spots, signals: live.alerts })}`,
    '',
    `  ${p.paint(truncate(i18n.t('langHint'), WIDTH - 2), 'gray')}`,
    ...wrap(i18n.t('webHint', { host: ctx.host }), WIDTH - 2).map((line) => `  ${p.paint(line, 'gray')}`),
    '',
  ]);
}

export function spotsScreen(ctx: ITerminalContext, entries: readonly ISpotEntry[], recent: ReadonlyMap<string, number>): string {
  const { p, i18n } = ctx;
  const lines = header(ctx, i18n.t('spotsTitle'), i18n.t('spotsCount', { count: entries.length }));
  if (entries.length === 0) return screen([...lines, `  ${i18n.t('spotsEmpty')}`, ...footer(ctx)]);
  const head = `  ${padStart(i18n.t('colNumber'), 3)}  ${padEnd(i18n.t('colSpot'), 30)} ${padEnd(i18n.t('colCity'), 18)} ${i18n.t('colWater')}`;
  lines.push(p.paint(head, 'bold', 'foam'), `  ${p.paint(GLYPH.h.repeat(WIDTH - 4), 'sea')}`);
  for (const entry of entries) {
    const number = p.paint(padStart(String(entry.number), 3), 'cyan', 'bold');
    lines.push(`  ${number}  ${padEnd(truncate(entry.spot.name, 30), 30)} ${p.paint(padEnd(truncate(entry.spot.city, 18), 18), 'gray')} ${waterStatus(ctx, recent.get(entry.spot.id) ?? 0)}`);
  }
  const example = entries[0] ? `curl -sL ${ctx.host}/spots/${entries[0].slug}` : '';
  return screen([...lines, '', ...wrap(i18n.t('spotsOpen', { host: ctx.host, example }), WIDTH - 4).map((line) => `  ${p.paint(line, 'gray')}`), ...footer(ctx)]);
}

function nowLine(ctx: ITerminalContext, forecast: ISpotForecast): string[] {
  const { p, i18n } = ctx;
  const hour = nextHours(forecast.hours, ctx.now, 1)[0];
  if (!hour) return [];
  const waves = `${formatNumber(waveHeight(hour), i18n.lang)} m ${GLYPH.mid} ${formatNumber(hour.wavePeriodS ?? hour.swellPeriodS, i18n.lang, 0)} s ${compassPoint(hour.waveDirectionDeg ?? hour.swellDirectionDeg, i18n.compass)}`;
  const wind = `${formatNumber(hour.windSpeedKmh, i18n.lang, 0)} km/h ${compassPoint(hour.windDirectionDeg, i18n.compass)} (${i18n.t('gusts')} ${formatNumber(hour.windGustsKmh, i18n.lang, 0)})`;
  const water = `${formatNumber(hour.seaSurfaceTemperatureC, i18n.lang)} ${GLYPH.degree}C`;
  return [
    rule(p, i18n.t('now')),
    `   ${p.paint(i18n.t('waves'), 'gray')} ${p.paint(waves, 'bold', 'cyan')}   ${p.paint(i18n.t('wind'), 'gray')} ${wind}`,
    `   ${p.paint(i18n.t('water'), 'gray')} ${p.paint(water, 'bold', 'foam')}`,
    '',
  ];
}

const CHART_ROWS = 6;

function swellChart(ctx: ITerminalContext, forecast: ISpotForecast, timeZone: string): string[] {
  const { p, i18n } = ctx;
  const hours = nextHours(forecast.hours, ctx.now, 24);
  const heights = hours.map((hour) => waveHeight(hour) ?? 0);
  if (heights.length === 0) return [];
  const top = Math.max(1, Math.ceil(Math.max(...heights) * 2) / 2);
  const lines = [rule(p, i18n.t('chart24'))];
  for (let row = CHART_ROWS - 1; row >= 0; row -= 1) {
    const label = row === CHART_ROWS - 1 ? formatNumber(top, i18n.lang) : row === 0 ? formatNumber(0, i18n.lang) : '';
    let cells = '';
    for (const height of heights) {
      const eighths = Math.round((height / top) * CHART_ROWS * 8) - row * 8;
      const glyph = GLYPH.eighths[Math.max(0, Math.min(8, eighths))] ?? ' ';
      cells += p.color(glyph.repeat(2), OCEAN[Math.min(OCEAN.length - 1, 3 + row * 2)] ?? 39);
    }
    lines.push(`  ${padStart(label, 5)} ${p.paint(GLYPH.tick, 'gray')}${cells}`);
  }
  let axis = '';
  hours.forEach((hour, index) => {
    if (index % 6 === 0) axis += padEnd(`${zoned(new Date(hour.time), timeZone).hour}h`, 12);
  });
  const peak = heights.indexOf(Math.max(...heights));
  const peakHour = hours[peak] ? zoned(new Date(hours[peak].time), timeZone).hour : 0;
  lines.push(`        ${p.paint(GLYPH.axis + GLYPH.h.repeat(heights.length * 2), 'gray')}`);
  lines.push(`         ${p.paint(axis.trimEnd(), 'gray')}   ${p.paint(`max ${formatNumber(Math.max(...heights), i18n.lang)} m @ ${peakHour}h`, 'bold', 'cyan')}`);
  return [...lines, ''];
}

function outlookTable(ctx: ITerminalContext, forecast: ISpotForecast, timeZone: string): string[] {
  const { p, i18n } = ctx;
  const days = dailyOutlook(forecast.hours, timeZone, zoned(ctx.now, timeZone).date, 7);
  if (days.length === 0) return [];
  const top = Math.max(1, ...days.map((day) => day.maxWaveM ?? 0));
  const lines = [
    rule(p, i18n.t('outlook')),
    p.paint(`   ${padEnd(i18n.t('colDay'), 8)} ${padEnd(i18n.t('colWaves'), 14)} ${' '.repeat(12)} ${padEnd(i18n.t('colPeriod'), 8)} ${padEnd(i18n.t('colWindMax'), 14)} ${i18n.t('colWaterTemp')}`, 'bold', 'foam'),
  ];
  for (const day of days) {
    const label = `${i18n.days[day.weekday] ?? ''} ${String(day.day).padStart(2, '0')}`;
    const waves = `${formatNumber(day.minWaveM, i18n.lang)}${GLYPH.dash}${formatNumber(day.maxWaveM, i18n.lang)} m`;
    const windTone: Tone = (day.maxWindKmh ?? 0) >= 40 ? 'red' : (day.maxWindKmh ?? 0) >= 25 ? 'yellow' : 'green';
    const wind = `${formatNumber(day.maxWindKmh, i18n.lang, 0)} km/h ${compassPoint(day.windDirectionDeg, i18n.compass)}`;
    lines.push(`   ${padEnd(label, 8)} ${p.paint(padEnd(waves, 14), 'bold')} ${bar(p, day.maxWaveM ?? 0, top, 12, 'cyan')} ${padEnd(`${formatNumber(day.periodS, i18n.lang, 0)} s`, 8)} ${p.paint(padEnd(wind, 14), windTone)} ${formatNumber(day.waterC, i18n.lang)} ${GLYPH.degree}C`);
  }
  return [...lines, ''];
}

function signalBlock(ctx: ITerminalContext, signal: ISpotSignal): string[] {
  const { p, i18n } = ctx;
  const recent = signal.recentReports === 0
    ? `${p.paint(GLYPH.dot, 'green')} ${p.paint(i18n.t('recentNone', { hours: signal.recentHours }), 'green')}`
    : `${p.paint(GLYPH.dot, signal.recentReports >= 3 ? 'red' : 'yellow')} ${p.paint(i18n.plural('recentSome', signal.recentReports, { hours: signal.recentHours, when: signal.latestReportAt ? ago(ctx, signal.latestReportAt) : '-' }), 'bold', signal.recentReports >= 3 ? 'red' : 'yellow')}`;
  const top = Math.max(1, signal.types.debris, signal.types.chemical, signal.types.bacteriological);
  const typeLine = (label: string, value: number, tone: Tone): string => `   ${padEnd(label, 10)} ${bar(p, value, top, 24, tone)} ${padStart(String(value), 3)}`;
  const lines = [
    rule(p, i18n.t('quality')),
    ...wrap(recent, 200).map((line) => `   ${line}`),
    `   ${p.paint(i18n.t('trend', { days: signal.trendDays, reports: signal.pollutionReports, sessions: signal.sessions }), 'gray')}`,
    typeLine(i18n.t('typeDebris'), signal.types.debris, 'sand'),
    typeLine(i18n.t('typeChemical'), signal.types.chemical, 'magenta'),
    typeLine(i18n.t('typeBacteriological'), signal.types.bacteriological, 'red'),
  ];
  if (signal.health) {
    lines.push(signal.health.suppressed
      ? `   ${p.paint(i18n.t('healthSuppressed', { min: signal.health.minGroupSize }), 'gray')}`
      : `   ${truncate(i18n.t('healthShown', { reports: signal.health.reports, otitis: signal.health.otitis, gastro: signal.health.gastroenteritis, skin: signal.health.skinIrritation, none: signal.health.none }), WIDTH - 3)}`);
  }
  lines.push(`   ${p.paint(i18n.t('disclaimer'), 'italic', 'gray')}`, '');
  return lines;
}

export function spotScreen(ctx: ITerminalContext, entry: ISpotEntry, forecast: { forecast: ISpotForecast; stale: boolean } | null, signal: ISpotSignal): string {
  const { p, i18n } = ctx;
  const { spot } = entry;
  const title = `${entry.number}. ${truncate(spot.name.toUpperCase(), 34)}`;
  const lines = header(ctx, title, `${truncate(spot.city, 18)} (${spot.countryCode}-${spot.adminAreaCode})`);
  if (forecast) {
    lines.push(...nowLine(ctx, forecast.forecast), ...swellChart(ctx, forecast.forecast, spot.timezone), ...outlookTable(ctx, forecast.forecast, spot.timezone));
    if (forecast.stale) lines.push(...notice(ctx, i18n.t('forecastStale'), 'yellow'));
    lines.push(...notice(ctx, i18n.t('forecastSource', { timezone: spot.timezone }), 'gray'), '');
  } else {
    lines.push(...notice(ctx, i18n.t('forecastUnavailable'), 'yellow'), '');
  }
  lines.push(...signalBlock(ctx, signal), rule(p, i18n.t('reportCta')), ...reportCommand(ctx, entry.slug), `   ${p.paint(i18n.t('reportTypes'), 'gray')}`);
  return screen([...lines, ...footer(ctx)]);
}

export function signalsScreen(ctx: ITerminalContext, rows: readonly IRecentEntry[], hours: number): string {
  const { p, i18n } = ctx;
  const lines = header(ctx, i18n.t('signalsTitle', { hours }).split(GLYPH.mid)[0]?.trim() ?? '', `< ${hours} h`);
  lines.push(`  ${p.paint(i18n.t('signalsTitle', { hours }), 'bold', rows.length ? 'yellow' : 'green')}`, '');
  if (rows.length === 0) {
    lines.push(`   ${p.paint(GLYPH.dot, 'green')} ${i18n.t('signalsNone', { hours })}`);
    return screen([...lines, '', ...hint(ctx, i18n.t('methodHint')), ...reportCommand(ctx, i18n.t('spotArg')), ...footer(ctx)]);
  }
  const top = Math.max(...rows.map((row) => row.reports));
  lines.push(p.paint(`  ${padStart(i18n.t('colNumber'), 3)}  ${padEnd(i18n.t('colSpot'), 24)} ${padEnd(i18n.t('colCity'), 14)} ${padEnd(i18n.t('colReports'), 18)} ${i18n.t('colLatest')}`, 'bold', 'foam'));
  lines.push(`  ${p.paint(GLYPH.h.repeat(WIDTH - 4), 'sea')}`);
  for (const row of rows) {
    const tone: Tone = row.reports >= 3 ? 'red' : 'yellow';
    lines.push(`  ${p.paint(padStart(String(row.entry.number), 3), 'cyan', 'bold')}  ${padEnd(truncate(row.entry.spot.name, 24), 24)} ${p.paint(padEnd(truncate(row.entry.spot.city, 14), 14), 'gray')} ${bar(p, row.reports, top, 12, tone)} ${p.paint(padStart(String(row.reports), 3), tone, 'bold')}   ${ago(ctx, row.latestAt)}`);
  }
  return screen([...lines, '', `  ${p.paint(truncate(`curl -sL ${ctx.host}/spots/<${i18n.t('colNumber')}>`, WIDTH - 2), 'gray')}`, ...hint(ctx, i18n.t('methodHint')), ...reportCommand(ctx, i18n.t('spotArg')), ...footer(ctx)]);
}

export function reportedScreen(ctx: ITerminalContext, entry: ISpotEntry, report: ICommunityReport, signal: ISpotSignal, retentionDays: number): string {
  const { p, i18n } = ctx;
  const names: Record<ICommunityReport['types'][number], string> = { debris: i18n.t('typeDebris'), chemical: i18n.t('typeChemical'), bacteriological: i18n.t('typeBacteriological') };
  const types = report.types.map((type) => names[type]).join(' + ');
  const at = zoned(report.createdAt, entry.spot.timezone);
  const minutes = new Intl.DateTimeFormat('en-US', { timeZone: entry.spot.timezone, minute: '2-digit' }).format(report.createdAt).padStart(2, '0');
  const receipt = [
    p.paint(`${GLYPH.dot} ${i18n.t('reportedTitle')}`, 'bold', 'green'),
    '',
    ...wrap(i18n.t('reportedLine', { types, spot: entry.spot.name, city: entry.spot.city, when: `${at.date} ${String(at.hour).padStart(2, '0')}:${minutes}` }), WIDTH - 6),
    ...wrap(i18n.t('reportedVisible'), WIDTH - 6),
    p.paint(truncate(i18n.t('reportedSee', { host: ctx.host, slug: entry.slug }), WIDTH - 6), 'cyan'),
    p.paint(truncate(i18n.t('reportedAnonymous', { days: retentionDays }), WIDTH - 6), 'gray'),
  ];
  return screen([...header(ctx, `${entry.number}. ${truncate(entry.spot.name.toUpperCase(), 34)}`, entry.spot.city), ...box(p, receipt, 1, 'green'), '', ...signalBlock(ctx, signal), ...footer(ctx)]);
}

export function helpScreen(ctx: ITerminalContext, exampleSlug: string): string {
  const { p, i18n } = ctx;
  return screen([
    ...header(ctx, i18n.t('helpTitle'), ''),
    rule(p, i18n.t('commands')),
    command(ctx, '/', i18n.t('cmdHome')),
    command(ctx, '/spots', i18n.t('cmdSpots')),
    command(ctx, `/spots/${i18n.t('spotArg')}`, i18n.t('cmdSpot')),
    command(ctx, '/signals', i18n.t('cmdSignals')),
    command(ctx, '/wave', i18n.t('cmdWave')),
    '',
    rule(p, i18n.t('act')),
    `   ${i18n.t('helpReport')}`,
    ...reportCommand(ctx, exampleSlug),
    `   ${p.paint(i18n.t('helpReportMany'), 'gray')}`,
    `   ${p.paint(i18n.t('reportTypes'), 'gray')}`,
    '',
    ...[i18n.t('helpSpot'), i18n.t('helpOptions'), i18n.t('helpPrivacy'), i18n.t('helpWeb')].flatMap((text) => wrap(text, WIDTH - 5).map((line, index) => `  ${index === 0 ? p.paint(GLYPH.mid, 'cyan') : ' '} ${line}`)),
    '',
  ]);
}

export function errorScreen(ctx: ITerminalContext, message: string, hint?: string): string {
  const { p, i18n } = ctx;
  const inner = WIDTH - 6;
  const lines = [...wrap(message, inner).map((line) => p.paint(line, 'bold', 'red')), ...(hint ? wrap(hint, inner).map((line) => p.paint(line, 'gray')) : [])];
  return screen([
    '',
    ...box(p, lines, 1, 'red'),
    '',
    command(ctx, '/', i18n.t('cmdHome')),
    command(ctx, '/spots', i18n.t('cmdSpots')),
    command(ctx, '/help', i18n.t('cmdHelp')),
    '',
  ]);
}
