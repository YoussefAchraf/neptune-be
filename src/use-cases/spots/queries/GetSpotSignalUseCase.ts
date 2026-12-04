/**
 * LAYER    use-cases/spots/queries
 * ROLE     GET /v1/spots/{spotId}/signal (task 021): the community water-quality signal of one verified spot -
 *          pollution reports of the last 72 hours, pollution and symptoms over 30 days. Public, anonymous
 *          aggregates; motivates surfers to open the spot before a session and shows their reports matter.
 * RULES    Symptom counts below SIGNAL_MIN_GROUP reports are suppressed (same rule as organization analytics,
 *          Q-007 rule 3); no health block at all while HEALTH_FEATURES_ENABLED is off.
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { ISpotReadRepository } from '../../../domain/interfaces/ISpotReadRepository';
import type { ISpotSignalCounts, ISpotSignalRepository } from '../../../domain/interfaces/ISpotSignalRepository';

export const SIGNAL_RECENT_HOURS = 72;
export const SIGNAL_TREND_DAYS = 30;
export const SIGNAL_MIN_GROUP = 5;

export type SpotHealthSignal = { minGroupSize: number; suppressed: true; reports?: undefined } | ({ minGroupSize: number; suppressed: false } & ISpotSignalCounts['health']);

export interface ISpotSignal {
  spotId: string;
  recentHours: number;
  trendDays: number;
  recentReports: number;
  latestReportAt: Date | null;
  sessions: number;
  pollutionReports: number;
  types: { debris: number; chemical: number; bacteriological: number };
  health: SpotHealthSignal | null;
}

export class GetSpotSignalUseCase {
  constructor(private readonly spots: ISpotReadRepository, private readonly signals: ISpotSignalRepository, private readonly clock: IClock, private readonly healthEnabled: boolean) {}

  async execute(spotId: string): Promise<ISpotSignal> {
    if (!(await this.spots.findVerifiedById(spotId))) throw AppError.notFound('Spot');
    const now = this.clock.now().getTime();
    const counts = await this.signals.forSpot(spotId, new Date(now - SIGNAL_RECENT_HOURS * 3_600_000), new Date(now - SIGNAL_TREND_DAYS * 86_400_000));
    const health: SpotHealthSignal | null = !this.healthEnabled
      ? null
      : counts.health.reports >= SIGNAL_MIN_GROUP
        ? { minGroupSize: SIGNAL_MIN_GROUP, suppressed: false, ...counts.health }
        : { minGroupSize: SIGNAL_MIN_GROUP, suppressed: true };
    return {
      spotId,
      recentHours: SIGNAL_RECENT_HOURS,
      trendDays: SIGNAL_TREND_DAYS,
      recentReports: counts.recentReports,
      latestReportAt: counts.latestReportAt,
      sessions: counts.sessions,
      pollutionReports: counts.pollutionReports,
      types: { debris: counts.debris, chemical: counts.chemical, bacteriological: counts.bacteriological },
      health,
    };
  }
}
