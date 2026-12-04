/**
 * LAYER    use-cases/spots/queries
 * ROLE     GET /v1/spots/signals (task 021): verified spots with pollution reported in the last 72 hours, for
 *          the map badges. Counts only.
 */
import { SIGNAL_RECENT_HOURS } from './GetSpotSignalUseCase';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IRecentSpotSignal, ISpotSignalRepository } from '../../../domain/interfaces/ISpotSignalRepository';

export const MAX_SIGNALS = 500;

export class ListSpotSignalsUseCase {
  constructor(private readonly signals: ISpotSignalRepository, private readonly clock: IClock) {}

  async execute(): Promise<{ recentHours: number; items: IRecentSpotSignal[] }> {
    const since = new Date(this.clock.now().getTime() - SIGNAL_RECENT_HOURS * 3_600_000);
    return { recentHours: SIGNAL_RECENT_HOURS, items: await this.signals.recent(since, MAX_SIGNALS) };
  }
}
