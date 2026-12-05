/**
 * LAYER    interface/controllers (shared helper)
 * ROLE     Streams text chunks as a file download (exports of tasks 008 and 011).
 * RULES    Honors backpressure (waits for 'drain') and stops reading when the client disconnects. Headers are sent
 *          with the first chunk, so an authorization or validation error raised before it still becomes a
 *          normal JSON error response; an error after it destroys the socket (truncated download, never a
 *          half file presented as complete).
 */
import { once } from 'node:events';
import type { Response } from 'express';

export async function streamDownload(res: Response, chunks: AsyncIterable<string>, filename: string, contentType: string): Promise<void> {
  const abort = new AbortController();
  const onClose = (): void => abort.abort();
  res.once('close', onClose);
  try {
    for await (const chunk of chunks) {
      if (abort.signal.aborted) return;
      if (!res.headersSent) res.attachment(filename).type(contentType).set('Cache-Control', 'no-store');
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
