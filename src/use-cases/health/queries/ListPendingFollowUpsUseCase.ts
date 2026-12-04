/**
 * LAYER    use-cases/<feature>/queries  (CQRS: QUERY)
 * ROLE     GET /v1/health-follow-ups/pending: the caller's sessions that ended 12 h - 7 days ago and still have
 *          no health check-in (the frontend shows a banner from it, task 009).
 * RULES    Only for a user with health consent: without consent the list is empty (nothing to ask).
 */
import { FOLLOW_UP_WINDOW } from '../../../domain/constants/health';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IHealthFollowUpRepository, IPendingFollowUp } from '../../../domain/interfaces/IHealthFollowUpRepository';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';

const MAX_PENDING = 10;

export class ListPendingFollowUpsUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly followUps: IHealthFollowUpRepository,
    private readonly clock: IClock,
  ) {}

  async execute(userId: string): Promise<{ consented: boolean; items: IPendingFollowUp[] }> {
    const user = await this.users.findById(userId);
    if (!user?.healthConsentAt) return { consented: false, items: [] };
    const now = this.clock.now().getTime();
    const items = await this.followUps.listPending(userId, new Date(now - FOLLOW_UP_WINDOW.toMs), new Date(now - FOLLOW_UP_WINDOW.fromMs), MAX_PENDING);
    return { consented: true, items };
  }
}
