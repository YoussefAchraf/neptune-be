/**
 * LAYER    use-cases/account/commands
 * ROLE     Daily job step `accountPurge` (task 013, wired in healthCheckInModule.dailyJobSteps): erases the users whose deletion was requested at least
 *          ACCOUNT_PURGE_DELAY_DAYS ago - health check-ins, membership (admin handed to the oldest other member
 *          when needed), tokens and the user row; surf sessions stay with no user (anonymous statistics).
 * RULES    Batched and bounded per run; each user is purged in its own transaction, so one failure never blocks
 *          the others and a re-run continues where it stopped (idempotent). Logs user ids only.
 */
import { ACCOUNT_PURGE_DELAY_DAYS } from './RequestAccountDeletionUseCase';
import type { IAccountDataRepository } from '../../../domain/interfaces/IAccountDataRepository';
import type { ILogger } from '../../../domain/interfaces/ILogger';

const BATCH = 50;
const MAX_BATCHES = 20;

export class PurgeDeletedAccountsUseCase {
  constructor(private readonly accountData: IAccountDataRepository, private readonly logger: ILogger) {}

  async execute(now: Date): Promise<{ purged: number; failed: number }> {
    const requestedBefore = new Date(now.getTime() - ACCOUNT_PURGE_DELAY_DAYS * 86_400_000);
    const failed = new Set<string>();
    let purged = 0;
    for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
      const ids = (await this.accountData.listDueForPurge(requestedBefore, BATCH + failed.size)).filter((id) => !failed.has(id)).slice(0, BATCH);
      if (ids.length === 0) break;
      for (const id of ids) {
        try {
          if ((await this.accountData.purge(id, requestedBefore)) === 'purged') {
            purged += 1;
            this.logger.info('account.purged', { userId: id });
          }
        } catch {
          failed.add(id);
          this.logger.error('account.purge_failed', { userId: id });
        }
      }
    }
    return { purged, failed: failed.size };
  }
}
