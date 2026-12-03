/**
 * LAYER    domain/interfaces (PORT - write side of CQRS)
 * ROLE     Persistence of single-use email tokens (verification, password reset).
 *          Implemented by infrastructure/repositories/PgEmailTokenRepository.ts.
 * RULES    Look-ups by token HASH only. Speaks entities.
 */
import type { EmailToken, EmailTokenPurpose } from '../entities/EmailToken';

export interface IEmailTokenRepository {
  findByHash(tokenHash: string): Promise<EmailToken | null>;
  /** Insert or update one token. */
  save(token: EmailToken): Promise<void>;
  /** Mark every unused token of this user and purpose as used (a newer link replaces older ones). */
  invalidateUnused(userId: string, purpose: EmailTokenPurpose, now: Date): Promise<void>;
}
