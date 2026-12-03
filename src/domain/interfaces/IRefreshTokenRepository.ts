/**
 * LAYER    domain/interfaces (PORT - write side of CQRS)
 * ROLE     What the auth commands need to persist refresh tokens (ADR 0002 rotation, ADR 0008 Postgres).
 *          Implemented by infrastructure/repositories/PgRefreshTokenRepository.ts.
 * RULES    Look-ups by token HASH only (the raw token never reaches the database). Speaks entities.
 */
import type { RefreshToken } from '../entities/RefreshToken';

export interface IRefreshTokenRepository {
  findByHash(tokenHash: string): Promise<RefreshToken | null>;
  /** Insert or update one token. */
  save(token: RefreshToken): Promise<void>;
  /** Revoke every still-active token of a family (reuse detection, logout). */
  revokeFamily(familyId: string, now: Date): Promise<void>;
  /** Revoke every still-active token of a user (password reset or change: sign out everywhere). */
  revokeAllForUser(userId: string, now: Date): Promise<void>;
}
