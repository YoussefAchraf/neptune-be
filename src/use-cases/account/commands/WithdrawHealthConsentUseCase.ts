/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND)
 * ROLE     DELETE /v1/account/health-consent: withdraws the health consent AND deletes every past follow-up of
 *          the user (Q-008 b). Idempotent.
 * RULES    Reports are deleted FIRST: if clearing the consent then fails, the user retries and nothing health
 *          related is left behind (the safe order without a cross-repository transaction). Logs counts only.
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IHealthFollowUpRepository } from '../../../domain/interfaces/IHealthFollowUpRepository';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';

export class WithdrawHealthConsentUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly followUps: IHealthFollowUpRepository,
    private readonly clock: IClock,
    private readonly logger: ILogger,
  ) {}

  async execute(command: { userId: string }): Promise<void> {
    const user = await this.users.findById(command.userId);
    if (!user || user.status === 'disabled') throw AppError.unauthenticated('Session no longer valid');
    const deleted = await this.followUps.deleteAllForUser(user.id);
    user.withdrawHealthConsent(this.clock.now());
    await this.users.save(user);
    this.logger.info('health.consent_withdrawn', { userId: user.id, deletedFollowUps: deleted });
  }
}
