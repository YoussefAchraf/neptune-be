/**
 * LAYER    domain/interfaces (PORT)
 * ROLE     What the daily jobs (task 009, ADR 0008: no in-process scheduler) need from storage: health reminder
 *          candidates and their "sent" marker, expired token cleanup. Account purge (task 013) joins here.
 * RULES    Every method is bounded (batch size) and idempotent when called twice.
 */
export interface IReminderCandidate {
  readonly surfSessionId: string;
  readonly userId: string;
  readonly email: string;
  readonly displayName: string;
  readonly spotName: string;
}

export interface IDailyJobsRepository {
  /**
   * Sessions that ended inside [endedFrom, endedTo], whose user has health consent and an active account, with no
   * reminder sent yet and no follow-up. Oldest first, at most `limit`.
   */
  listReminderCandidates(endedFrom: Date, endedTo: Date, limit: number): Promise<IReminderCandidate[]>;
  /** Sets healthReminderSentAt on those sessions when still null; returns the number of rows changed. */
  markRemindersSent(surfSessionIds: string[], now: Date): Promise<number>;
  /** Deletes refresh tokens and email tokens that expired before `now`; returns both counts. */
  deleteExpiredTokens(now: Date): Promise<{ refreshTokens: number; emailTokens: number }>;
}
