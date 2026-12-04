/**
 * LAYER    interface/controllers
 * ROLE     HTTP adapter of the admin exports: streams the CSV produced by ExportSessionsUseCase.
 * RULES    No business logic (authorization, anonymization and audit live in the use case).
 */
import type { Request, Response } from 'express';
import { streamDownload } from './streamDownload';
import type { ExportSessionsUseCase } from '../../use-cases/exports/queries/ExportSessionsUseCase';
import { authenticatedUser } from '../middlewares/authenticateMiddleware';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import type { ExportSessionsQuery } from '../validation/exportSchemas';

export class ExportController {
  constructor(private readonly exportSessions: ExportSessionsUseCase) {}

  async surfSessionsCsv(_req: Request, res: Response): Promise<void> {
    const { from, to } = validatedInput<ExportSessionsQuery>(res, 'query');
    await streamDownload(res, this.exportSessions.execute(authenticatedUser(res), from, to), 'surf-sessions.csv', 'text/csv; charset=utf-8');
  }
}
