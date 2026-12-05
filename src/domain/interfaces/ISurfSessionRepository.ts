/**
 * LAYER    domain/interfaces
 * ROLE     Persists sessions and restricts private reads and edits to the owner.
 */
import type { SurfSession } from '../entities/SurfSession';

export interface ISessionCursor { startedAt: Date; id: string }

/** Personal logbook figures (task 016). Months are UTC calendar months ('YYYY-MM'). */
export interface ILogbookTotals {
  sessions: number;
  minutes: number;
  spots: number;
  /** Sessions where the user reported pollution (level other than none). */
  pollutionReports: number;
  /** Sessions started outside the official bathing season (domain/constants/bathingSeason.ts, task 022). */
  offSeasonSessions: number;
  offSeasonMinutes: number;
  firstSessionAt: Date | null;
  byMonth: { month: string; sessions: number; minutes: number }[];
  favoriteSpot: { id: string; name: string; sessions: number } | null;
}

export interface ISurfSessionRepository {
  create(session: SurfSession): Promise<void>;
  updateOwned(userId: string, session: SurfSession): Promise<boolean>;
  findOwned(userId: string, id: string): Promise<SurfSession | null>;
  listOwned(userId: string, limit: number, cursor?: ISessionCursor): Promise<SurfSession[]>;
  /** byMonth covers sessions started at or after `since` only. */
  summaryFor(userId: string, since: Date): Promise<ILogbookTotals>;
}
