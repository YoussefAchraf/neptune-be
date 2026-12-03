/**
 * LAYER    interface/controllers
 * ROLE     Surf sessions API.
 */
import type { Request, Response } from 'express';
import { AppError } from '../../domain/errors/AppError';
import type { ISessionCursor } from '../../domain/interfaces/ISurfSessionRepository';
import type { CreateSessionUseCase } from '../../use-cases/surf-sessions/commands/CreateSessionUseCase';
import type { UpdateSessionUseCase } from '../../use-cases/surf-sessions/commands/UpdateSessionUseCase';
import type { GetSessionUseCase } from '../../use-cases/surf-sessions/queries/GetSessionUseCase';
import type { ListSessionsUseCase } from '../../use-cases/surf-sessions/queries/ListSessionsUseCase';
import type { SessionInput } from '../../use-cases/surf-sessions/SessionInput';
import { authenticatedUser } from '../middlewares/authenticateMiddleware';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import { presentSession } from '../presenters/SurfSessionPresenter';
import { cursorSchema } from '../validation/surfSessionSchemas';

function decodeCursor(cursor: string): ISessionCursor {
  try {
    return cursorSchema.parse(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')));
  } catch {
    throw AppError.validation({ cursor: 'validation.cursor' });
  }
}

export class SurfSessionController {
  constructor(private readonly createSession: CreateSessionUseCase, private readonly listSessions: ListSessionsUseCase,
    private readonly getSession: GetSessionUseCase, private readonly updateSession: UpdateSessionUseCase) {}

  async create(_req: Request, res: Response): Promise<void> {
    const { userId } = authenticatedUser(res);
    const session = await this.createSession.execute(userId, validatedInput<SessionInput>(res, 'body'));
    res.status(201).json({ session: presentSession(session) });
  }
  async list(_req: Request, res: Response): Promise<void> {
    const { userId } = authenticatedUser(res);
    const { limit = 20, cursor } = validatedInput<{ limit?: number; cursor?: string }>(res, 'query');
    const { items, next } = await this.listSessions.execute(userId, limit, cursor ? decodeCursor(cursor) : undefined);
    res.json({ items: items.map(presentSession), nextCursor: next ? Buffer.from(JSON.stringify(next)).toString('base64url') : null });
  }
  async get(_req: Request, res: Response): Promise<void> {
    const { userId } = authenticatedUser(res);
    const { id } = validatedInput<{ id: string }>(res, 'params');
    res.json({ session: presentSession(await this.getSession.execute(userId, id)) });
  }
  async patch(_req: Request, res: Response): Promise<void> {
    const { userId } = authenticatedUser(res);
    const { id } = validatedInput<{ id: string }>(res, 'params');
    const session = await this.updateSession.execute(userId, id, validatedInput<Partial<SessionInput>>(res, 'body'));
    res.json({ session: presentSession(session) });
  }
}
