/**
 * TEST UNIT  Terminal version (task 028): text layout helpers, spot names, forecast shaping, the two
 * dictionaries, form parsing and the 80-column rule on every screen (with and without colors).
 */
import type { Spot } from '../../src/domain/entities/Spot';
import type { ForecastHour, ISpotForecast } from '../../src/domain/entities/SpotForecast';
import { Painter, WIDTH, padEnd, stripAnsi, truncate, visibleWidth, wrap } from '../../src/interface/presenters/terminal/ansi';
import { findSpot, indexSpots, slugify } from '../../src/interface/presenters/terminal/spotIndex';
import { compassPoint, dailyOutlook, nextHours } from '../../src/interface/presenters/terminal/terminalForecast';
import { errorScreen, helpScreen, homeScreen, reportedScreen, signalsScreen, spotScreen, spotsScreen } from '../../src/interface/presenters/terminal/terminalScreens';
import type { ITerminalContext } from '../../src/interface/presenters/terminal/terminalScreens';
import { dictionaryKeys, translator } from '../../src/interface/presenters/terminal/terminalText';
import type { TerminalLang } from '../../src/interface/presenters/terminal/terminalText';
import { WAVE_ROWS, waveFrame } from '../../src/interface/presenters/terminal/terminalWave';
import { terminalReportBodySchema } from '../../src/interface/validation/terminalSchemas';
import type { ISpotSignal } from '../../src/use-cases/spots/queries/GetSpotSignalUseCase';

const now = new Date('2026-12-05T10:20:00Z');

function spot(id: number, name: string, city = 'Biarritz'): Spot {
  return { id: `00000000-0000-4000-8000-00000000000${id}`, name, city, countryCode: 'FR', adminAreaCode: '64', lat: 43.48, lng: -1.56, timezone: 'Europe/Paris',
    seabed: 'sand', breakType: 'beach', status: 'verified', submittedBy: null, verifiedBy: null, createdAt: now, updatedAt: now };
}

function hours(count: number): ForecastHour[] {
  return Array.from({ length: count }, (_, index) => ({
    time: new Date(Date.UTC(2026, 11, 5, 0) + index * 3_600_000).toISOString(),
    waveHeightM: 1 + 0.7 * Math.sin(index / 5), wavePeriodS: 11, waveDirectionDeg: 290, swellHeightM: 1, swellPeriodS: 12, swellDirectionDeg: 280,
    windSpeedKmh: 10 + (index % 30), windGustsKmh: 25, windDirectionDeg: 45, seaLevelHeightM: 0.4, seaSurfaceTemperatureC: 14.2,
  }));
}

const signal: ISpotSignal = { spotId: spot(1, 'x').id, recentHours: 72, trendDays: 30, recentReports: 3, latestReportAt: new Date('2026-12-05T08:00:00Z'), sessions: 12,
  pollutionReports: 4, types: { debris: 3, chemical: 1, bacteriological: 0 }, health: { minGroupSize: 5, suppressed: true } };

function context(lang: TerminalLang, color: boolean, host = 'neptune-fe.onrender.com'): ITerminalContext {
  return { p: new Painter(color), i18n: translator(lang), host, now };
}

describe('text layout', () => {
  it('measures, pads, cuts and wraps on visible columns, ignoring ANSI colors', () => {
    const painted = new Painter(true).paint('Biarritz', 'bold', 'cyan');
    expect(painted).not.toBe('Biarritz');
    expect(visibleWidth(painted)).toBe(8);
    expect(stripAnsi(padEnd(painted, 10))).toBe('Biarritz  ');
    expect(new Painter(false).paint('Biarritz', 'red')).toBe('Biarritz');
    expect(truncate('Cote des Basques', 8)).toBe('Cote de…');
    expect(wrap('one two three four', 9)).toEqual(['one two', 'three', 'four']);
  });

  it('draws a wave frame of fixed height and width', () => {
    const frame = waveFrame(new Painter(true), 3);
    expect(frame).toHaveLength(WAVE_ROWS);
    for (const line of frame) expect(visibleWidth(line)).toBeLessThanOrEqual(WIDTH);
  });
});

describe('spot names', () => {
  const entries = indexSpots([spot(3, 'Marbella'), spot(1, 'Grande Plage'), spot(2, 'Côte des Basques'), spot(4, 'Grande Plage', 'Saint-Malo')]);

  it('numbers spots by name and builds unique slugs without accents', () => {
    expect(slugify("Côte des Basques - L'Ouest!")).toBe('cote-des-basques-l-ouest');
    expect(entries.map((entry) => [entry.number, entry.slug])).toEqual([[1, 'cote-des-basques'], [2, 'grande-plage-biarritz'], [3, 'grande-plage-saint-malo'], [4, 'marbella']]);
  });

  it('finds a spot by number, slug, unique prefix or web id', () => {
    expect(findSpot(entries, '4')?.spot.name).toBe('Marbella');
    expect(findSpot(entries, 'MARBELLA')?.number).toBe(4);
    expect(findSpot(entries, 'cote')?.number).toBe(1);
    expect(findSpot(entries, spot(3, 'x').id)?.number).toBe(4);
    expect(findSpot(entries, 'grande')).toBeUndefined();
    expect(findSpot(entries, '9')).toBeUndefined();
  });
});

describe('forecast shaping', () => {
  it('starts at the current hour, groups days in the spot time zone and names directions', () => {
    const all = hours(24 * 8);
    expect(nextHours(all, now, 3).map((hour) => hour.time)).toEqual(['2026-12-05T10:00:00.000Z', '2026-12-05T11:00:00.000Z', '2026-12-05T12:00:00.000Z']);
    const days = dailyOutlook(all, 'Europe/Paris', '2026-12-05', 7);
    expect(days).toHaveLength(7);
    expect(days[0]).toMatchObject({ date: '2026-12-05', weekday: 6, day: 5 });
    expect(compassPoint(290, translator('fr').compass)).toBe('O');
    expect(compassPoint(290, translator('en').compass)).toBe('W');
    expect(compassPoint(null, translator('en').compass)).toBe('-');
  });
});

describe('texts and input', () => {
  it('keeps the same keys in French and English', () => {
    expect(dictionaryKeys('en')).toEqual(dictionaryKeys('fr'));
    expect(translator('fr').plural('waterReports', 1)).toBe('1 signalement');
    expect(translator('en').plural('waterReports', 2)).toBe('2 reports');
  });

  it('reads the report type from French or English words, one or several', () => {
    expect(terminalReportBodySchema.parse({ type: 'déchets, mousse' })).toEqual({ types: ['debris', 'chemical'] });
    expect(terminalReportBodySchema.parse({ type: ['bacterio', 'debris'] })).toEqual({ types: ['bacteriological', 'debris'] });
    expect(terminalReportBodySchema.parse({ debris: '' })).toEqual({ types: ['debris'] });
    expect(terminalReportBodySchema.parse({ type: 'lava' })).toEqual({ types: ['lava'] });
  });
});

describe('screens', () => {
  const entries = indexSpots([spot(1, 'Grande Plage'), spot(2, 'Côte des Basques')]);
  const entry = entries[0]!;
  const forecast: ISpotForecast = { spotId: entry.spot.id, fetchedAt: now, source: 'open-meteo', hours: hours(24 * 8) };
  const report = { id: 'r1', spotId: entry.spot.id, types: ['debris' as const], source: 'terminal' as const, createdAt: now };

  const render = (ctx: ITerminalContext): Record<string, string> => ({
    home: homeScreen(ctx, { spots: 2, alerts: 1 }),
    spots: spotsScreen(ctx, entries, new Map([[entry.spot.id, 3]])),
    spot: spotScreen(ctx, entry, { forecast, stale: true }, signal),
    spotWithoutForecast: spotScreen(ctx, entry, null, { ...signal, recentReports: 0, health: null }),
    signals: signalsScreen(ctx, [{ entry, reports: 3, latestAt: new Date('2026-12-05T08:00:00Z') }], 72),
    noSignals: signalsScreen(ctx, [], 72),
    reported: reportedScreen(ctx, entry, report, signal, 90),
    help: helpScreen(ctx, entry.slug),
    error: errorScreen(ctx, ctx.i18n.t('spotNotFound', { spot: 'nowhere' }), ctx.i18n.t('spotNotFoundHint', { host: ctx.host })),
  });

  it.each([['fr', true], ['fr', false], ['en', true], ['en', false]] as const)('fit 80 columns and contain no HTML (%s, colors %s)', (lang, color) => {
    for (const [name, text] of Object.entries(render(context(lang, color)))) {
      for (const line of text.split('\n')) expect([name, visibleWidth(line)]).toEqual([name, Math.min(visibleWidth(line), WIDTH)]);
      expect(text).not.toMatch(/<\/?(html|body|div|p|span|script)\b/i);
      expect(text.includes('\u001b[')).toBe(color);
    }
  });

  it('home lists the name, the three-line pitch and the commands', () => {
    const home = stripAnsi(render(context('fr', false))['home'] ?? '');
    expect(home).toContain("Le carnet de bord des surfeurs au service de la qualité de l'eau");
    for (const path of ['/spots', '/spots/<spot>', '/signals', '/wave', '/help']) expect(home).toContain(path);
    expect(home).toContain('curl -sL -d "type=debris" neptune-fe.onrender.com/spots/<spot>/report');
    expect(home).toContain('2 spots suivis');
  });

  it('spot screen shows the forecast, the signal and the report command for that spot', () => {
    const screen = stripAnsi(render(context('en', false))['spot'] ?? '');
    expect(screen).toContain('1. CÔTE DES BASQUES');
    expect(screen).toContain('SWELL OVER THE NEXT 24 HOURS');
    expect(screen).toContain('Cached forecast');
    expect(screen).toContain('3 pollution reports in the last 72 hours (latest: 2 h ago)');
    expect(screen).toContain('neptune-fe.onrender.com/spots/cote-des-basques/report');
    expect(stripAnsi(render(context('en', false))['spotWithoutForecast'] ?? '')).toContain('Forecast unavailable');
  });

  it('splits the report command on two lines when the host is long', () => {
    const screen = stripAnsi(helpScreen(context('fr', false, 'a-very-long-preview-host-name.example.org'), 'cote-des-basques'));
    expect(screen).toContain('curl -sL -d "type=debris" \\\n     a-very-long-preview-host-name.example.org/spots/cote-des-basques/report');
  });
});
