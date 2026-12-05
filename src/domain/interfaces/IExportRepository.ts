/**
 * LAYER    domain/interfaces (PORT)
 * ROLE     Row-level export source (task 008 platform CSV, task 011 organization CSV / GeoJSON): bounded keyset
 *          batches of sessions with their spot, and the audit trail (Q-007 rule 4).
 * RULES    `regions: null` = no regional restriction (super admin platform export, ngo_free organizations);
 *          `[]` = nothing visible. Audits with an organizationId are written inside that tenant (RLS).
 */
import type { IOrganizationRegion } from './IOrganizationRepository';
import type { SessionRecord } from '../entities/SurfSession';

export type ExportCursor = Pick<SessionRecord, 'id' | 'startedAt'>;
export type ExportRow = Pick<SessionRecord, 'id' | 'userId' | 'startedAt' | 'endedAt' | 'durationMinutes' | 'swimmersCount' | 'watermenCount' | 'fishingBoatsCount' | 'leisureBoatsCount' | 'sailingBoatsCount' | 'productsUsed' | 'pollutionLevel' | 'pollutionTypes' | 'reviewStatus'> & {
  spot: { name: string; city: string; countryCode: string; adminAreaCode: string; lat: number; lng: number };
};

export interface IExportFilter {
  from: Date;
  to: Date;
  spotId: string | null;
  regions: IOrganizationRegion[] | null;
}

export type ExportFormat = 'csv' | 'geojson';

export interface IExportAudit {
  userId: string;
  organizationId: string | null;
  format: ExportFormat;
  filter: IExportFilter;
  rowCount: number;
}

export interface IExportRepository {
  batch(filter: IExportFilter, after?: ExportCursor): Promise<ExportRow[]>;
  audit(entry: IExportAudit): Promise<void>;
}
