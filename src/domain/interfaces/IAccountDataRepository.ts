/**
 * LAYER    domain/interfaces (PORT)
 * ROLE     Everything Neptune holds about one user, for the GDPR export (Art. 15 / 20) and the erasure purge
 *          (Art. 17), task 013. Implemented by infrastructure/repositories/PgAccountDataRepository.ts.
 * RULES    The export never carries secrets (password hash, token hashes). The purge keeps surf sessions with a
 *          NULL user (anonymous statistics, schema SET NULL) and deletes everything else tied to the person.
 */
export interface IExportedSession {
  id: string;
  spot: { id: string; name: string; city: string };
  startedAt: Date;
  endedAt: Date;
  durationMinutes: number;
  crowd: { swimmers: number | null; watermen: number | null; fishingBoats: number | null; leisureBoats: number | null; sailingBoats: number | null };
  productsUsed: string[];
  productsOther: string | null;
  pollutionLevel: string;
  pollutionTypes: string[];
  notes: string | null;
  forecastAtSession: unknown;
  reviewStatus: string;
  /** Photo metadata (task 015); the bytes are downloadable from GET /v1/photos/{id}. */
  photos: { id: string; mimeType: string; width: number; height: number; bytes: number; createdAt: Date }[];
  createdAt: Date;
  updatedAt: Date;
}

export interface IExportedHealthFollowUp {
  surfSessionId: string;
  symptoms: string[];
  reportedAt: Date;
}

export interface IExportedMembership {
  organization: { name: string; slug: string };
  orgRole: string;
  joinedAt: Date;
}

export interface IAccountData {
  surfSessions: IExportedSession[];
  healthFollowUps: IExportedHealthFollowUp[];
  membership: IExportedMembership | null;
  spotSubmissions: { id: string; name: string; createdAt: Date }[];
}

export type PurgeOutcome = 'purged' | 'missing';

export interface IAccountDataRepository {
  exportFor(userId: string): Promise<IAccountData>;
  /** Ids of users whose deletion was requested before `requestedBefore`, oldest first. */
  listDueForPurge(requestedBefore: Date, limit: number): Promise<string[]>;
  /**
   * One transaction: health follow-ups and the membership deleted (the oldest other member becomes admin when
   * the user was the last admin of a non-empty organization), then the user row (sessions SET NULL; refresh and
   * email tokens cascade). Re-checks deletionRequestedAt <= requestedBefore, so a stale id is a no-op.
   */
  purge(userId: string, requestedBefore: Date): Promise<PurgeOutcome>;
}
