/**
 * LAYER    domain/interfaces
 * ROLE     Persists sessions and restricts private reads and edits to the owner.
 */
import type { SurfSession } from '../entities/SurfSession';

export interface ISessionCursor { startedAt: Date; id: string }

export interface ISurfSessionRepository {
  create(session: SurfSession): Promise<void>;
  updateOwned(userId: string, session: SurfSession): Promise<boolean>;
  findOwned(userId: string, id: string): Promise<SurfSession | null>;
  listOwned(userId: string, limit: number, cursor?: ISessionCursor): Promise<SurfSession[]>;
}
