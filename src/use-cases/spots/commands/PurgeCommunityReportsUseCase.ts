/**
 * LAYER    use-cases/spots/commands  (CQRS: COMMAND)
 * ROLE     Task 028 daily job step: anonymous community reports older than the retention window are deleted
 *          (free-tier rule: no unbounded history table). Idempotent.
 */
import { COMMUNITY_REPORT_RETENTION_DAYS } from '../../../domain/constants/communityReports';
import type { ISpotSignalRepository } from '../../../domain/interfaces/ISpotSignalRepository';

export class PurgeCommunityReportsUseCase {
  constructor(private readonly signals: ISpotSignalRepository) {}

  async execute(now: Date): Promise<{ purged: number }> {
    return { purged: await this.signals.purgeCommunityReports(new Date(now.getTime() - COMMUNITY_REPORT_RETENTION_DAYS * 86_400_000)) };
  }
}
