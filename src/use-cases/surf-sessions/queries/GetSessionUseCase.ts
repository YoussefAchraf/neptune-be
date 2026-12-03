/**
 * LAYER    use-cases/surf-sessions
 * ROLE     Owner-scoped surf session application logic.
 */
import type { SurfSession } from '../../../domain/entities/SurfSession';
import { AppError } from '../../../domain/errors/AppError';
import type { ISurfSessionRepository } from '../../../domain/interfaces/ISurfSessionRepository';

export class GetSessionUseCase {
  constructor(private readonly sessions: ISurfSessionRepository) {}

  async execute(userId: string, id: string): Promise<SurfSession> {
    const session = await this.sessions.findOwned(userId, id);
    if (!session) throw AppError.notFound('Session');
    return session;
  }
}
