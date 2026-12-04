/**
 * LAYER    use-cases/analytics/queries
 * ROLE     GET /v1/orgs/{orgSlug}/exports/surf-sessions.(csv|geojson) (task 011): the organization's visible
 *          sessions (regions, range <= 2 years, optional spot) as anonymized rows, audited with the
 *          organization id (Q-007). Same stream as the platform export (sessionExportStream.ts).
 */
import type { ExportFormat, IExportRepository } from '../../../domain/interfaces/IExportRepository';
import type { IIdGenerator } from '../../../domain/interfaces/IIdGenerator';
import type { IOrganizationRepository } from '../../../domain/interfaces/IOrganizationRepository';
import { streamSessionExport } from '../../exports/sessionExportStream';
import type { IOrganizationAccess } from '../../organizations/organizationAccess';
import { analyticsFilter } from '../analyticsScope';
import type { IAnalyticsQuery } from '../analyticsScope';

export class ExportOrganizationSessionsUseCase {
  constructor(private readonly exports: IExportRepository, private readonly organizations: IOrganizationRepository, private readonly ids: IIdGenerator) {}

  async execute(access: IOrganizationAccess, format: ExportFormat, query: IAnalyticsQuery): Promise<AsyncIterable<string>> {
    const filter = await analyticsFilter(this.organizations, access, query);
    return streamSessionExport({ repository: this.exports, ids: this.ids, filter, format, userId: access.actor.userId, organizationId: access.organization.id });
  }
}
