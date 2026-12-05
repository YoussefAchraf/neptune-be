/**
 * LAYER    domain/interfaces (PORT)
 * ROLE     Organization analytics aggregates (task 011, contracts/openapi/analytics.yaml): one SQL aggregate per
 *          dashboard block over the sessions the organization may see (regions, Q-006), a date range and an
 *          optional spot. Implemented by infrastructure/repositories/PgAnalyticsRepository.ts.
 * RULES    Aggregates only - never a user id or name. Health buckets come raw; the use case suppresses groups
 *          below the minimum size (Q-007 rule 3).
 */
import type { IOrganizationRegion } from './IOrganizationRepository';

export interface IAnalyticsFilter {
  from: Date;
  to: Date;
  spotId: string | null;
  /** null = every region (ngo_free, super admin view of such an organization). */
  regions: IOrganizationRegion[] | null;
}

export interface IAnalyticsSummary {
  sessions: number;
  exposureMinutes: number;
  activeSpots: number;
  contributors: number;
  averages: { swimmers: number | null; watermen: number | null; fishingBoats: number | null; leisureBoats: number | null; sailingBoats: number | null };
}

export interface ISpotAggregate {
  spotId: string;
  name: string;
  city: string;
  countryCode: string;
  adminAreaCode: string;
  lat: number;
  lng: number;
  sessions: number;
  exposureMinutes: number;
  pollutedSessions: number;
}

export interface IMonthAggregate {
  month: string;
  sessions: number;
  exposureMinutes: number;
}

export interface ICountByKey {
  key: string;
  sessions: number;
}

export interface IHealthMonth {
  month: string;
  reports: number;
  otitis: number;
  gastroenteritis: number;
  skinIrritation: number;
  none: number;
}

/** One UTC month of the advocacy report (task 023). Pollution counts leave out sessions a moderator rejected. */
export interface ISeasonMonth {
  month: string;
  sessions: number;
  exposureMinutes: number;
  pollutionReports: number;
  debris: number;
  chemical: number;
  bacteriological: number;
}

export interface ISeasonSpot {
  name: string;
  city: string;
  countryCode: string;
  sessions: number;
  exposureMinutes: number;
  pollutionReports: number;
}

export interface IAnalyticsRepository {
  summary(filter: IAnalyticsFilter): Promise<IAnalyticsSummary>;
  /** Most active spots first, at most `limit`. */
  spots(filter: IAnalyticsFilter, limit: number): Promise<ISpotAggregate[]>;
  exposureByMonth(filter: IAnalyticsFilter): Promise<IMonthAggregate[]>;
  products(filter: IAnalyticsFilter): Promise<ICountByKey[]>;
  pollution(filter: IAnalyticsFilter): Promise<{ levels: ICountByKey[]; types: ICountByKey[] }>;
  healthByMonth(filter: IAnalyticsFilter): Promise<IHealthMonth[]>;
  /** Task 023: per UTC month, with pollution reports and types. */
  seasonMonths(filter: IAnalyticsFilter): Promise<ISeasonMonth[]>;
  /** Task 023: distinct contributors inside and outside the bathing season. */
  contributorsBySeason(filter: IAnalyticsFilter): Promise<{ inSeason: number; offSeason: number }>;
  /** Task 023: spots with the most sessions outside the bathing season, at most `limit`. */
  topOffSeasonSpots(filter: IAnalyticsFilter, limit: number): Promise<ISeasonSpot[]>;
}
