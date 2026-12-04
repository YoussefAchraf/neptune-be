/**
 * LAYER    use-cases/analytics/queries
 * ROLE     GET /v1/orgs/{orgSlug}/analytics/advocacy?year=YYYY (task 023): the year-round evidence report of an
 *          organization - exposure, contributors and pollution reports inside vs outside the official bathing
 *          season, the share of exposure that summer-only monitoring misses, the busiest off-season spots, and
 *          symptom rates. Same visibility as the dashboard (regions, subscription, membership).
 * RULES    Health: only months with at least HEALTH_MIN_GROUP reports are summed (the dashboard rule - so no
 *          figure here can be subtracted from the dashboard to reveal a suppressed month), and a season half
 *          below HEALTH_MIN_GROUP is suppressed as a whole. Pollution reports exclude moderator-rejected ones.
 */
import { HEALTH_MIN_GROUP } from './GetOrganizationAnalyticsUseCase';
import { BATHING_SEASON_FIRST_MONTH, BATHING_SEASON_LAST_MONTH, isBathingSeasonMonth } from '../../../domain/constants/bathingSeason';
import { AppError } from '../../../domain/errors/AppError';
import type { IAnalyticsRepository, IHealthMonth, ISeasonMonth, ISeasonSpot } from '../../../domain/interfaces/IAnalyticsRepository';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IOrganizationRegion, IOrganizationRepository } from '../../../domain/interfaces/IOrganizationRepository';
import type { IOrganizationAccess } from '../../organizations/organizationAccess';
import { analyticsFilter } from '../analyticsScope';

export const ADVOCACY_TOP_SPOTS = 5;
export const ADVOCACY_FIRST_YEAR = 2020;

export interface ISeasonHalf {
  sessions: number;
  exposureMinutes: number;
  contributors: number;
  pollutionReports: number;
  types: { debris: number; chemical: number; bacteriological: number };
}

export type HealthHalf = { suppressed: true } | ({ suppressed: false } & Omit<IHealthMonth, 'month'>);

export interface IAdvocacyReport {
  year: number;
  organization: { name: string; slug: string };
  regions: IOrganizationRegion[] | null;
  bathingSeason: { firstMonth: number; lastMonth: number };
  minGroupSize: number;
  inSeason: ISeasonHalf;
  offSeason: ISeasonHalf;
  /** Shares outside the season (0..1, 3 decimals), null when nothing was logged. */
  offSeasonShare: { sessions: number | null; exposure: number | null; pollutionReports: number | null };
  months: (Omit<ISeasonMonth, 'debris' | 'chemical' | 'bacteriological'> & { inSeason: boolean })[];
  topOffSeasonSpots: ISeasonSpot[];
  health: { inSeason: HealthHalf; offSeason: HealthHalf };
  generatedAt: Date;
}

const monthNumber = (month: string): number => Number(month.slice(5, 7));
const share = (part: number, total: number): number | null => (total > 0 ? Math.round((part / total) * 1000) / 1000 : null);

function half(rows: readonly ISeasonMonth[], contributors: number): ISeasonHalf {
  const sum = (key: keyof Omit<ISeasonMonth, 'month'>): number => rows.reduce((total, row) => total + row[key], 0);
  return { sessions: sum('sessions'), exposureMinutes: sum('exposureMinutes'), contributors, pollutionReports: sum('pollutionReports'),
    types: { debris: sum('debris'), chemical: sum('chemical'), bacteriological: sum('bacteriological') } };
}

function healthHalf(months: readonly IHealthMonth[]): HealthHalf {
  const published = months.filter((month) => month.reports >= HEALTH_MIN_GROUP);
  const sum = (key: keyof Omit<IHealthMonth, 'month'>): number => published.reduce((total, month) => total + month[key], 0);
  const reports = sum('reports');
  if (reports < HEALTH_MIN_GROUP) return { suppressed: true };
  return { suppressed: false, reports, otitis: sum('otitis'), gastroenteritis: sum('gastroenteritis'), skinIrritation: sum('skinIrritation'), none: sum('none') };
}

export class GetAdvocacyReportUseCase {
  constructor(private readonly analytics: IAnalyticsRepository, private readonly organizations: IOrganizationRepository, private readonly clock: IClock) {}

  async execute(access: IOrganizationAccess, year: number): Promise<IAdvocacyReport> {
    const now = this.clock.now();
    if (year < ADVOCACY_FIRST_YEAR || year > now.getUTCFullYear()) throw AppError.validation({ year: 'validation.year' });
    const filter = await analyticsFilter(this.organizations, access, { from: new Date(Date.UTC(year, 0, 1)), to: new Date(Date.UTC(year + 1, 0, 1)) });
    const [rows, contributors, spots, health] = await Promise.all([
      this.analytics.seasonMonths(filter),
      this.analytics.contributorsBySeason(filter),
      this.analytics.topOffSeasonSpots(filter, ADVOCACY_TOP_SPOTS),
      this.analytics.healthByMonth(filter),
    ]);
    const inSeason = half(rows.filter((row) => isBathingSeasonMonth(monthNumber(row.month))), contributors.inSeason);
    const offSeason = half(rows.filter((row) => !isBathingSeasonMonth(monthNumber(row.month))), contributors.offSeason);
    const byMonth = new Map(rows.map((row) => [row.month, row]));
    const months = Array.from({ length: 12 }, (_, index) => {
      const month = `${year}-${String(index + 1).padStart(2, '0')}`;
      const row = byMonth.get(month);
      return { month, inSeason: isBathingSeasonMonth(index + 1), sessions: row?.sessions ?? 0, exposureMinutes: row?.exposureMinutes ?? 0, pollutionReports: row?.pollutionReports ?? 0 };
    });
    return {
      year,
      organization: { name: access.organization.name, slug: access.organization.slug },
      regions: filter.regions,
      bathingSeason: { firstMonth: BATHING_SEASON_FIRST_MONTH, lastMonth: BATHING_SEASON_LAST_MONTH },
      minGroupSize: HEALTH_MIN_GROUP,
      inSeason,
      offSeason,
      offSeasonShare: {
        sessions: share(offSeason.sessions, inSeason.sessions + offSeason.sessions),
        exposure: share(offSeason.exposureMinutes, inSeason.exposureMinutes + offSeason.exposureMinutes),
        pollutionReports: share(offSeason.pollutionReports, inSeason.pollutionReports + offSeason.pollutionReports),
      },
      months,
      topOffSeasonSpots: spots,
      health: {
        inSeason: healthHalf(health.filter((month) => isBathingSeasonMonth(monthNumber(month.month)))),
        offSeason: healthHalf(health.filter((month) => !isBathingSeasonMonth(monthNumber(month.month)))),
      },
      generatedAt: now,
    };
  }
}
