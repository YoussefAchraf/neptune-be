/**
 * LAYER    interface/controllers
 * ROLE     Organization analytics and exports HTTP adapter (task 011). The organization access was resolved by
 *          the route (organizationAccessMiddleware); aggregates and anonymization live in the use cases.
 */
import type { Request, Response } from 'express';
import { streamDownload } from './streamDownload';
import type { ExportFormat } from '../../domain/interfaces/IExportRepository';
import type { ExportOrganizationSessionsUseCase } from '../../use-cases/analytics/queries/ExportOrganizationSessionsUseCase';
import type { GetAdvocacyReportUseCase } from '../../use-cases/analytics/queries/GetAdvocacyReportUseCase';
import type { AnalyticsSection, GetOrganizationAnalyticsUseCase } from '../../use-cases/analytics/queries/GetOrganizationAnalyticsUseCase';
import { organizationAccess } from '../middlewares/organizationAccessMiddleware';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import type { AdvocacyQuery, AnalyticsQuery } from '../validation/analyticsSchemas';

type Handler = (req: Request, res: Response) => Promise<void>;

const CONTENT_TYPES: Record<ExportFormat, string> = { csv: 'text/csv; charset=utf-8', geojson: 'application/geo+json; charset=utf-8' };

export class AnalyticsController {
  constructor(private readonly analytics: GetOrganizationAnalyticsUseCase, private readonly exports: ExportOrganizationSessionsUseCase,
    private readonly advocacyReport: GetAdvocacyReportUseCase) {}

  /** Task 023: the yearly advocacy report. */
  async advocacy(_req: Request, res: Response): Promise<void> {
    const { year } = validatedInput<AdvocacyQuery>(res, 'query');
    const report = await this.advocacyReport.execute(organizationAccess(res), year);
    res.set('Cache-Control', 'private, max-age=60').json({ report: { ...report, generatedAt: report.generatedAt.toISOString() } });
  }

  section(section: AnalyticsSection): Handler {
    return async (_req: Request, res: Response): Promise<void> => {
      const query = validatedInput<AnalyticsQuery>(res, 'query');
      res.set('Cache-Control', 'private, max-age=60').json(await this.analytics.execute(organizationAccess(res), section, query));
    };
  }

  exportSessions(format: ExportFormat): Handler {
    return async (_req: Request, res: Response): Promise<void> => {
      const query = validatedInput<AnalyticsQuery>(res, 'query');
      const access = organizationAccess(res);
      const chunks = await this.exports.execute(access, format, query);
      await streamDownload(res, chunks, `${access.organization.slug}-surf-sessions.${format}`, CONTENT_TYPES[format]);
    };
  }
}
