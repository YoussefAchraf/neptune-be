/**
 * TEST HELPER  In-memory IEmailTokenRepository (same behavior as PgEmailTokenRepository over one Map), storing
 * snapshots like database rows.
 */
import type { EmailTokenPurpose, IEmailTokenProps } from '../../src/domain/entities/EmailToken';
import { EmailToken } from '../../src/domain/entities/EmailToken';
import type { IEmailTokenRepository } from '../../src/domain/interfaces/IEmailTokenRepository';

export class InMemoryEmailTokenStore implements IEmailTokenRepository {
  private readonly rows = new Map<string, IEmailTokenProps>();

  async findByHash(tokenHash: string): Promise<EmailToken | null> {
    const row = [...this.rows.values()].find((r) => r.tokenHash === tokenHash);
    return row ? EmailToken.fromPersistence(row) : null;
  }

  async save(token: EmailToken): Promise<void> {
    this.rows.set(token.id, token.toProps());
  }

  async invalidateUnused(userId: string, purpose: EmailTokenPurpose, now: Date): Promise<void> {
    for (const [id, row] of this.rows) {
      if (row.userId === userId && row.purpose === purpose && row.usedAt === null) this.rows.set(id, { ...row, usedAt: now });
    }
  }

  /** Test inspection only. */
  all(): IEmailTokenProps[] {
    return [...this.rows.values()];
  }
}
