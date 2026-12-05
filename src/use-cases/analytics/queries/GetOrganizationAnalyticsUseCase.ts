/**
 * LAYER    use-cases/analytics/queries
 * ROLE     GET /v1/orgs/{orgSlug}/analytics/{section} (task 011): the dashboard blocks of an organization -
 *          summary, spots (map), exposure by month, products, pollution, health. Members (analysts, admins) and
 *          super admins (audited by the access check).
 * RULES    Health is aggregates only, and any month with fewer than HEALTH_MIN_GROUP reports is suppressed
 *          (Q-007 rule 3) - its counts are not returned at all; the totals only count published months.
 */
import type { IAnalyticsRepository, IHealthMonth } from '../../../domain/interfaces/IAnalyticsRepository';
import type { IOrganizationRepository } from '../../../domain/interfaces/IOrganizationRepository';
import type { IOrganizationAccess } from '../../organizations/organizationAccess';
import { analyticsFilter } from '../analyticsScope';
import type { IAnalyticsQuery } from '../analyticsScope';

export const HEALTH_MIN_GROUP = 5;
const MAX_SPOTS = 500;

export const ANALYTICS_SECTIONS = ['summary', 'spots', 'exposure-by-month', 'products', 'pollution', 'health'] as const;
export type AnalyticsSection = (typeof ANALYTICS_SECTIONS)[number];

export type HealthBucket = IHealthMonth | { month: string; suppressed: true };

export class GetOrganizationAnalyticsUseCase {
  constructor(private readonly analytics: IAnalyticsRepository, private readonly organizations: IOrganizationRepository) {}

  async execute(access: IOrganizationAccess, section: AnalyticsSection, query: IAnalyticsQuery): Promise<Record<string, unknown>> {
    const filter = await analyticsFilter(this.organizations, access, query);
    switch (section) {
      case 'summary':
        return { summary: await this.analytics.summary(filter) };
      case 'spots':
        return { items: await this.analytics.spots(filter, MAX_SPOTS) };
      case 'exposure-by-month':
        return { items: await this.analytics.exposureByMonth(filter) };
      case 'products':
        return { items: await this.analytics.products(filter) };
      case 'pollution':
        return this.analytics.pollution(filter);
      case 'health': {
        const months = await this.analytics.healthByMonth(filter);
        const published = months.filter((month) => month.reports >= HEALTH_MIN_GROUP);
        const buckets: HealthBucket[] = months.map((month) => (month.reports >= HEALTH_MIN_GROUP ? month : { month: month.month, suppressed: true }));
        const sum = (key: keyof Omit<IHealthMonth, 'month'>): number => published.reduce((total, month) => total + month[key], 0);
        return {
          minGroupSize: HEALTH_MIN_GROUP,
          totals: { reports: sum('reports'), otitis: sum('otitis'), gastroenteritis: sum('gastroenteritis'), skinIrritation: sum('skinIrritation'), none: sum('none') },
          buckets,
        };
      }
    }
  }
}
