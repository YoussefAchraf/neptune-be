/**
 * LAYER    use-cases/exports/queries
 * ROLE     GET /v1/admin/exports/surf-sessions.csv (task 008): super admins export every session of a range
 *          (max 366 days) as anonymized CSV, audited. Streaming and anonymization: sessionExportStream.ts.
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IExportRepository } from '../../../domain/interfaces/IExportRepository';
import type { IIdGenerator } from '../../../domain/interfaces/IIdGenerator';
import { streamSessionExport } from '../sessionExportStream';

export class ExportSessionsUseCase {
  constructor(private readonly repository: IExportRepository, private readonly ids: IIdGenerator) {}

  execute(actor: IAccessTokenClaims, from: Date, to: Date): AsyncIterable<string> {
    if (actor.platformRole !== 'super_admin') throw AppError.forbidden();
    const span = to.getTime() - from.getTime();
    if (!Number.isFinite(span) || span <= 0 || span > 366 * 86400000) throw AppError.validation({ to: 'validation.dateRange' });
    return streamSessionExport({
      repository: this.repository, ids: this.ids, format: 'csv', userId: actor.userId, organizationId: null,
      filter: { from, to, spotId: null, regions: null },
    });
  }
}
