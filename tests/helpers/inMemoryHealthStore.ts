/**
 * TEST HELPER  In-memory health check-in storage (task 009): implements IHealthFollowUpRepository and
 * IDailyJobsRepository over a list of session stubs the test arranges, plus the user store for the reminder
 * candidates (consent, status). Same rules as the Pg adapters: everything scoped by user id, one report per session.
 */
import type { InMemoryUserStore } from './inMemoryUserStore';
import { HealthFollowUp } from '../../src/domain/entities/HealthFollowUp';
import type { IDailyJobsRepository, IReminderCandidate } from '../../src/domain/interfaces/IDailyJobsRepository';
import type { IHealthFollowUpRepository, IOwnedSessionTimes, IPendingFollowUp } from '../../src/domain/interfaces/IHealthFollowUpRepository';

export interface ISessionStub {
  id: string;
  userId: string | null;
  spotId: string;
  spotName: string;
  startedAt: Date;
  endedAt: Date;
  healthReminderSentAt: Date | null;
}

export class InMemoryHealthStore implements IHealthFollowUpRepository, IDailyJobsRepository {
  readonly sessions: ISessionStub[] = [];
  readonly followUps = new Map<string, HealthFollowUp>();
  expiredTokensDeleted = 0;

  constructor(private readonly users: InMemoryUserStore) {}

  addSession(stub: Omit<ISessionStub, 'healthReminderSentAt' | 'spotName' | 'spotId'> & Partial<ISessionStub>): ISessionStub {
    const session = { spotId: '00000000-0000-4000-8000-0000000005f0', spotName: 'Hossegor', healthReminderSentAt: null, ...stub };
    this.sessions.push(session);
    return session;
  }

  async listPending(userId: string, endedFrom: Date, endedTo: Date, limit: number): Promise<IPendingFollowUp[]> {
    return this.sessions
      .filter((s) => s.userId === userId && s.endedAt >= endedFrom && s.endedAt <= endedTo && !this.followUps.has(s.id))
      .sort((a, b) => b.endedAt.getTime() - a.endedAt.getTime())
      .slice(0, limit)
      .map((s) => ({ surfSessionId: s.id, spotId: s.spotId, spotName: s.spotName, startedAt: s.startedAt, endedAt: s.endedAt }));
  }

  async findOwnedSession(userId: string, surfSessionId: string): Promise<IOwnedSessionTimes | null> {
    const session = this.sessions.find((s) => s.id === surfSessionId && s.userId === userId);
    return session ? { id: session.id, endedAt: session.endedAt } : null;
  }

  async upsert(followUp: HealthFollowUp): Promise<HealthFollowUp> {
    const existing = this.followUps.get(followUp.props.surfSessionId);
    const stored = HealthFollowUp.fromPersistence(existing ? { ...existing.props, symptoms: followUp.props.symptoms, reportedAt: followUp.props.reportedAt } : followUp.props);
    this.followUps.set(stored.props.surfSessionId, stored);
    return stored;
  }

  async deleteAllForUser(userId: string): Promise<number> {
    let count = 0;
    for (const [key, value] of this.followUps) {
      if (value.props.userId === userId) {
        this.followUps.delete(key);
        count += 1;
      }
    }
    return count;
  }

  async listReminderCandidates(endedFrom: Date, endedTo: Date, limit: number): Promise<IReminderCandidate[]> {
    const candidates: IReminderCandidate[] = [];
    for (const s of [...this.sessions].sort((a, b) => a.endedAt.getTime() - b.endedAt.getTime())) {
      const userId = s.userId;
      if (!userId || s.endedAt < endedFrom || s.endedAt > endedTo || s.healthReminderSentAt || this.followUps.has(s.id)) continue;
      const user = await this.users.findById(userId);
      if (!user?.healthConsentAt || user.status !== 'active' || user.deletionRequestedAt) continue;
      candidates.push({ surfSessionId: s.id, userId, email: user.email, displayName: user.displayName, spotName: s.spotName });
    }
    return candidates.slice(0, limit);
  }

  async markRemindersSent(surfSessionIds: string[], now: Date): Promise<number> {
    let count = 0;
    for (const s of this.sessions) {
      if (surfSessionIds.includes(s.id) && !s.healthReminderSentAt) {
        s.healthReminderSentAt = now;
        count += 1;
      }
    }
    return count;
  }

  async deleteExpiredTokens(): Promise<{ refreshTokens: number; emailTokens: number }> {
    return { refreshTokens: 0, emailTokens: 0 };
  }
}
