/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND)
 * ROLE     POST /v1/internal/jobs/daily (ADR 0008: no in-process scheduler; a scheduled workflow or
 *          `npm run jobs:daily` calls it). Steps: (a) health check-in reminder emails, (b) expired token cleanup,
 *          (c) later steps register through `extraSteps` (task 013 account purge).
 * RULES    Idempotent: a reminder is marked sent right after its email left, so a second run sends nothing
 *          again; a failed email stays unmarked and is retried by the next run. Reminders only when the health
 *          feature is on. Bounded work per run. Logs counts and ids only.
 */
import { REMINDER_WINDOW } from '../../../domain/constants/health';
import type { IAccountMailer } from '../../../domain/interfaces/IAccountMailer';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IDailyJobsRepository } from '../../../domain/interfaces/IDailyJobsRepository';
import type { ILogger } from '../../../domain/interfaces/ILogger';

const BATCH = 100;
const MAX_BATCHES = 10;

export interface IDailyJobStep {
  readonly name: string;
  run(now: Date): Promise<Record<string, number>>;
}

export interface IDailyJobsReport {
  healthReminders: number;
  healthRemindersFailed: number;
  expiredRefreshTokens: number;
  expiredEmailTokens: number;
  [step: string]: number;
}

export class RunDailyJobsUseCase {
  constructor(
    private readonly jobs: IDailyJobsRepository,
    private readonly mailer: IAccountMailer,
    private readonly clock: IClock,
    private readonly logger: ILogger,
    private readonly options: { healthEnabled: boolean; extraSteps?: IDailyJobStep[] },
  ) {}

  async execute(): Promise<IDailyJobsReport> {
    const now = this.clock.now();
    const reminders = this.options.healthEnabled ? await this.sendReminders(now) : { sent: 0, failed: 0 };
    const tokens = await this.jobs.deleteExpiredTokens(now);
    const report: IDailyJobsReport = {
      healthReminders: reminders.sent,
      healthRemindersFailed: reminders.failed,
      expiredRefreshTokens: tokens.refreshTokens,
      expiredEmailTokens: tokens.emailTokens,
    };
    for (const step of this.options.extraSteps ?? []) {
      for (const [key, value] of Object.entries(await step.run(now))) report[`${step.name}.${key}`] = value;
    }
    this.logger.info('jobs.daily_done', { ...report });
    return report;
  }

  private async sendReminders(now: Date): Promise<{ sent: number; failed: number }> {
    const endedFrom = new Date(now.getTime() - REMINDER_WINDOW.toMs);
    const endedTo = new Date(now.getTime() - REMINDER_WINDOW.fromMs);
    const failedIds = new Set<string>();
    let sent = 0;
    for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
      const candidates = (await this.jobs.listReminderCandidates(endedFrom, endedTo, BATCH + failedIds.size))
        .filter((candidate) => !failedIds.has(candidate.surfSessionId));
      if (candidates.length === 0) break;
      for (const candidate of candidates.slice(0, BATCH)) {
        try {
          // The account has no stored locale yet; French is the product default (task 001).
          await this.mailer.sendHealthReminder({ to: candidate.email, locale: 'fr', displayName: candidate.displayName });
          sent += await this.jobs.markRemindersSent([candidate.surfSessionId], now);
        } catch {
          failedIds.add(candidate.surfSessionId);
          this.logger.warn('jobs.health_reminder_failed', { userId: candidate.userId, surfSessionId: candidate.surfSessionId });
        }
      }
    }
    return { sent, failed: failedIds.size };
  }
}
