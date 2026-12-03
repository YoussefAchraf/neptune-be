/**
 * LAYER    use-cases/surf-sessions
 * ROLE     Owner-scoped surf session application logic.
 */
import type { SurfSession } from '../../../domain/entities/SurfSession';
import type { ISessionCursor, ISurfSessionRepository } from '../../../domain/interfaces/ISurfSessionRepository';

export class ListSessionsUseCase {
  constructor(private readonly sessions: ISurfSessionRepository) {}

  async execute(userId: string, limit: number, cursor?: ISessionCursor): Promise<{ items: SurfSession[]; next: ISessionCursor | null }> {
    const rows = await this.sessions.listOwned(userId, limit + 1, cursor);
    const items = rows.slice(0, limit);
    const last = items.at(-1)?.record;
    return { items, next: rows.length > limit && last ? { id: last.id, startedAt: last.startedAt } : null };
  }
}
