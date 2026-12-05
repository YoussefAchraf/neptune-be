/**
 * LAYER    use-cases/surf-sessions/queries
 * ROLE     GET /v1/surf-sessions/mine/summary (task 016): the signed-in user's logbook - totals, the last 12 UTC
 *          months (every month present, zero when empty, oldest first), the favourite spot and the 5 latest
 *          sessions. Motivates surfers to keep logging (brief: motivation before / after sessions).
 */
import type { SurfSession } from '../../../domain/entities/SurfSession';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { ILogbookTotals, ISurfSessionRepository } from '../../../domain/interfaces/ISurfSessionRepository';

export const SUMMARY_MONTHS = 12;
export const SUMMARY_RECENT = 5;

export interface ILogbookSummary extends ILogbookTotals {
  recent: SurfSession[];
}

export function lastMonths(now: Date, count = SUMMARY_MONTHS): string[] {
  const months: string[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    months.push(`${day.getUTCFullYear()}-${String(day.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return months;
}

export class GetLogbookSummaryUseCase {
  constructor(private readonly sessions: ISurfSessionRepository, private readonly clock: IClock) {}

  async execute(userId: string): Promise<ILogbookSummary> {
    const now = this.clock.now();
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (SUMMARY_MONTHS - 1), 1));
    const [totals, recent] = await Promise.all([this.sessions.summaryFor(userId, since), this.sessions.listOwned(userId, SUMMARY_RECENT)]);
    const counted = new Map(totals.byMonth.map((row) => [row.month, row]));
    const byMonth = lastMonths(now).map((month) => counted.get(month) ?? { month, sessions: 0, minutes: 0 });
    return { ...totals, byMonth, recent };
  }
}
