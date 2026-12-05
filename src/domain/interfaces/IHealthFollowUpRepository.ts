/**
 * LAYER    domain/interfaces (PORT)
 * ROLE     Health check-in persistence (task 009): the caller's sessions waiting for a report, the session a
 *          report is about, upsert of one report per session, and the withdrawal purge.
 * RULES    Every method is scoped to one user id: no method lets a user read or write another user's data.
 */
import type { HealthFollowUp } from '../entities/HealthFollowUp';

export interface IPendingFollowUp {
  readonly surfSessionId: string;
  readonly spotId: string;
  readonly spotName: string;
  readonly startedAt: Date;
  readonly endedAt: Date;
}

export interface IOwnedSessionTimes {
  readonly id: string;
  readonly endedAt: Date;
}

export interface IHealthFollowUpRepository {
  /** The user's sessions that ended inside [endedFrom, endedTo] and have no follow-up, most recent first. */
  listPending(userId: string, endedFrom: Date, endedTo: Date, limit: number): Promise<IPendingFollowUp[]>;
  /** The user's own session (null when it does not exist or belongs to someone else). */
  findOwnedSession(userId: string, surfSessionId: string): Promise<IOwnedSessionTimes | null>;
  /** Insert, or replace the symptoms of the existing report for that session. */
  upsert(followUp: HealthFollowUp): Promise<HealthFollowUp>;
  /** Consent withdrawal (Q-008 b): deletes every report of the user, returns how many. */
  deleteAllForUser(userId: string): Promise<number>;
}
