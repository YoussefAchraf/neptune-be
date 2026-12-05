/**
 * LAYER    use-cases/spots/commands  (CQRS: COMMAND)
 * ROLE     Task 028: an anonymous quick pollution report on a verified spot, sent from the terminal
 *          (curl -d "type=debris" <site>/spots/<spot>/report). It counts at once in the spot water-quality
 *          signal (task 021), so it shows on the web map, the spot page and the terminal.
 * RULES    Verified spots only. One to three distinct pollution types, nothing else: no user, no IP address,
 *          no free text (abuse surface and GDPR). Abuse is bounded by the interface rate limit and the 90-day purge.
 */
import type { CommunityReportSource } from '../../../domain/constants/communityReports';
import { POLLUTION_TYPES } from '../../../domain/entities/SurfSession';
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IIdGenerator } from '../../../domain/interfaces/IIdGenerator';
import type { ISpotReadRepository } from '../../../domain/interfaces/ISpotReadRepository';
import type { ICommunityReport, ISpotSignalRepository } from '../../../domain/interfaces/ISpotSignalRepository';

export type PollutionType = (typeof POLLUTION_TYPES)[number];

export interface ISubmitCommunityReportInput {
  spotId: string;
  types: readonly string[];
  source: CommunityReportSource;
}

export function isPollutionType(value: string): value is PollutionType {
  return (POLLUTION_TYPES as readonly string[]).includes(value);
}

export class SubmitCommunityReportUseCase {
  constructor(private readonly spots: ISpotReadRepository, private readonly signals: ISpotSignalRepository,
    private readonly ids: IIdGenerator, private readonly clock: IClock) {}

  async execute(input: ISubmitCommunityReportInput): Promise<ICommunityReport> {
    const types = [...new Set(input.types)];
    if (types.length === 0 || !types.every(isPollutionType)) throw AppError.validation({ type: 'validation.pollutionType' });
    if (!(await this.spots.findVerifiedById(input.spotId))) throw AppError.notFound('Spot');
    const report: ICommunityReport = { id: this.ids.next(), spotId: input.spotId, types, source: input.source, createdAt: this.clock.now() };
    await this.signals.addCommunityReport(report);
    return report;
  }
}

