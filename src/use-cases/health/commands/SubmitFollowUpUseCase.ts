/**
 * LAYER    use-cases/<feature>/commands  (CQRS: COMMAND)
 * ROLE     PUT /v1/health-follow-ups/{surfSessionId}: the caller reports how they felt after one of their sessions
 *          (task 009). One report per session; a second PUT replaces the symptoms (upsert).
 * RULES    Consent required (403 CONSENT_REQUIRED). The session must be the caller's (404 otherwise, never 403:
 *          no existence leak). Accepted from 12 hours to 7 days after the session ended (422 outside).
 *          Symptoms rules live in the HealthFollowUp entity. Logs the user id only, never the symptoms.
 */
import { FOLLOW_UP_WINDOW } from '../../../domain/constants/health';
import type { HealthSymptom } from '../../../domain/constants/health';
import { HealthFollowUp } from '../../../domain/entities/HealthFollowUp';
import { AppError } from '../../../domain/errors/AppError';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { IHealthFollowUpRepository } from '../../../domain/interfaces/IHealthFollowUpRepository';
import type { IIdGenerator } from '../../../domain/interfaces/IIdGenerator';
import type { IUserRepository } from '../../../domain/interfaces/IUserRepository';

export class SubmitFollowUpUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly followUps: IHealthFollowUpRepository,
    private readonly ids: IIdGenerator,
    private readonly clock: IClock,
  ) {}

  async execute(command: { userId: string; surfSessionId: string; symptoms: HealthSymptom[] }): Promise<HealthFollowUp> {
    const user = await this.users.findById(command.userId);
    if (!user || user.status === 'disabled') throw AppError.unauthenticated('Session no longer valid');
    if (!user.healthConsentAt) throw AppError.consentRequired();
    const session = await this.followUps.findOwnedSession(user.id, command.surfSessionId);
    if (!session) throw AppError.notFound('Surf session');
    const now = this.clock.now();
    const elapsed = now.getTime() - session.endedAt.getTime();
    if (elapsed < FOLLOW_UP_WINDOW.fromMs || elapsed > FOLLOW_UP_WINDOW.toMs) {
      throw AppError.validation({ surfSessionId: 'validation.followUpWindow' });
    }
    const followUp = HealthFollowUp.create({ id: this.ids.next(), surfSessionId: session.id, userId: user.id, symptoms: command.symptoms, reportedAt: now });
    return this.followUps.upsert(followUp);
  }
}
