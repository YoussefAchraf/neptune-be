/**
 * TEST HELPER  In-memory IRefreshTokenRepository (same behavior as PgRefreshTokenRepository over one Map).
 * Stores snapshots (toProps) so a test cannot mutate stored state through an entity it still holds -
 * exactly like a database row.
 */
import type { IRefreshTokenProps } from '../../src/domain/entities/RefreshToken';
import { RefreshToken } from '../../src/domain/entities/RefreshToken';
import type { IRefreshTokenRepository } from '../../src/domain/interfaces/IRefreshTokenRepository';

export class InMemoryRefreshTokenStore implements IRefreshTokenRepository {
  private readonly rows = new Map<string, IRefreshTokenProps>();

  async findByHash(tokenHash: string): Promise<RefreshToken | null> {
    const row = [...this.rows.values()].find((r) => r.tokenHash === tokenHash);
    return row ? RefreshToken.fromPersistence(row) : null;
  }

  async save(token: RefreshToken): Promise<void> {
    this.rows.set(token.id, token.toProps());
  }

  async revokeFamily(familyId: string, now: Date): Promise<void> {
    for (const [id, row] of this.rows) {
      if (row.familyId === familyId && row.revokedAt === null) this.rows.set(id, { ...row, revokedAt: now });
    }
  }

  async revokeAllForUser(userId: string, now: Date): Promise<void> {
    for (const [id, row] of this.rows) {
      if (row.userId === userId && row.revokedAt === null) this.rows.set(id, { ...row, revokedAt: now });
    }
  }

  /** Test inspection only. */
  all(): IRefreshTokenProps[] {
    return [...this.rows.values()];
  }
}
