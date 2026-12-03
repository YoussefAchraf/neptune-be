/**
 * LAYER    interface/controllers
 * ROLE     HTTP adapter of the admin exports: streams the CSV produced by ExportSessionsUseCase.
 * RULES    No business logic (authorization, anonymization and audit live in the use case). Honors backpressure
 *          (waits for 'drain') and stops reading when the client disconnects. Headers are sent with the first
 *          chunk, so an authorization or validation error still becomes a normal JSON error response.
 */
import { once } from 'node:events';
import type { Request, Response } from 'express';
import type { ExportSessionsUseCase } from '../../use-cases/exports/queries/ExportSessionsUseCase';
import { authenticatedUser } from '../middlewares/authenticateMiddleware';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import type { ExportSessionsQuery } from '../validation/exportSchemas';

export class ExportController {
  constructor(private readonly exportSessions: ExportSessionsUseCase) {}

  async surfSessionsCsv(_req: Request, res: Response): Promise<void> {
    const { from, to } = validatedInput<ExportSessionsQuery>(res, 'query');
    const chunks = this.exportSessions.execute(authenticatedUser(res), from, to);
    const abort = new AbortController();
    const onClose = (): void => abort.abort();
    res.once('close', onClose);
    try {
      for await (const chunk of chunks) {
        if (abort.signal.aborted) return;
        if (!res.headersSent) res.attachment('surf-sessions.csv').type('text/csv; charset=utf-8').set('Cache-Control', 'no-store');
        if (!res.write(chunk)) await once(res, 'drain', { signal: abort.signal });
      }
      res.end();
    } catch (error) {
      if (abort.signal.aborted) return;
      if (res.headersSent) {
        res.destroy();
        return;
      }
      throw error;
    } finally {
      res.off('close', onClose);
    }
  }
}
