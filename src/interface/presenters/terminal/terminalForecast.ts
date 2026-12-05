/**
 * LAYER    interface/presenters/terminal
 * ROLE     Forecast shaping for the terminal (task 028), the same rules as the web spot page
 *          (rt-fe src/features/spots/forecast.ts): current hour, next N hours, a per-day outlook in the spot's
 *          time zone; wave height = total sea state, swell as fallback. Plus number and direction formatting.
 */
import type { ForecastHour } from '../../../domain/entities/SpotForecast';

export interface IZoned {
  date: string;
  hour: number;
  day: number;
  weekday: number;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function zoned(at: Date, timeZone: string): IZoned {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes): string => parts.find((item) => item.type === type)?.value ?? '';
  return { date: `${part('year')}-${part('month')}-${part('day')}`, hour: Number(part('hour')) % 24, day: Number(part('day')), weekday: Math.max(0, WEEKDAYS.indexOf(part('weekday'))) };
}

export function waveHeight(hour: ForecastHour): number | null {
  return hour.waveHeightM ?? hour.swellHeightM;
}

export function nextHours(hours: readonly ForecastHour[], now: Date, count: number): ForecastHour[] {
  const hourStart = Math.floor(now.getTime() / 3_600_000) * 3_600_000;
  const found = hours.findIndex((hour) => new Date(hour.time).getTime() >= hourStart);
  const start = found < 0 ? Math.max(0, hours.length - 1) : found;
  return hours.slice(start, start + count);
}

export interface IDayOutlook {
  date: string;
  weekday: number;
  day: number;
  minWaveM: number | null;
  maxWaveM: number | null;
  periodS: number | null;
  maxWindKmh: number | null;
  windDirectionDeg: number | null;
  waterC: number | null;
}

function extreme(values: (number | null)[], pick: (a: number, b: number) => number): number | null {
  const present = values.filter((value): value is number => value !== null);
  return present.length ? present.reduce((a, b) => pick(a, b)) : null;
}

export function dailyOutlook(hours: readonly ForecastHour[], timeZone: string, today: string, days: number): IDayOutlook[] {
  const buckets = new Map<string, { zoned: IZoned; items: ForecastHour[] }>();
  for (const hour of hours) {
    const at = zoned(new Date(hour.time), timeZone);
    if (at.date < today) continue;
    const bucket = buckets.get(at.date);
    if (bucket) bucket.items.push(hour);
    else buckets.set(at.date, { zoned: at, items: [hour] });
  }
  return [...buckets.values()].slice(0, days).map(({ zoned: at, items }) => {
    const middle = items[Math.floor(items.length / 2)] ?? items[0];
    const temps = items.map((item) => item.seaSurfaceTemperatureC).filter((value): value is number => value !== null);
    return {
      date: at.date,
      weekday: at.weekday,
      day: at.day,
      minWaveM: extreme(items.map(waveHeight), Math.min),
      maxWaveM: extreme(items.map(waveHeight), Math.max),
      periodS: extreme(items.map((item) => item.wavePeriodS ?? item.swellPeriodS), Math.max),
      maxWindKmh: extreme(items.map((item) => item.windSpeedKmh), Math.max),
      windDirectionDeg: middle?.windDirectionDeg ?? null,
      waterC: temps.length ? temps.reduce((sum, value) => sum + value, 0) / temps.length : null,
    };
  });
}

/** 8-point compass label of a direction in degrees (where the wind or swell comes from). */
export function compassPoint(degrees: number | null, labels: readonly string[]): string {
  if (degrees === null || labels.length !== 8) return '-';
  return labels[Math.round((((degrees % 360) + 360) % 360) / 45) % 8] ?? '-';
}

export function formatNumber(value: number | null, lang: string, digits = 1): string {
  if (value === null || !Number.isFinite(value)) return '-';
  return new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}
