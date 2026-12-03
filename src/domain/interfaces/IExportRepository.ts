/**
 * LAYER    domain/interfaces
 * ROLE     Provides observations and records completed exports.
 */
import type { SessionRecord } from '../entities/SurfSession';

export type ExportCursor = Pick<SessionRecord, 'id' | 'startedAt'>;
export type ExportRow = Pick<SessionRecord, 'id' | 'userId' | 'startedAt' | 'endedAt' | 'durationMinutes' | 'swimmersCount' | 'watermenCount' | 'fishingBoatsCount' | 'leisureBoatsCount' | 'sailingBoatsCount' | 'productsUsed' | 'pollutionLevel' | 'pollutionTypes' | 'reviewStatus'> & {
  spot: { name: string; city: string; countryCode: string; adminAreaCode: string; lat: number; lng: number };
};
export interface IExportRepository {
  batch(from: Date, to: Date, after?: ExportCursor): Promise<ExportRow[]>;
  audit(userId: string, from: Date, to: Date, rowCount: number): Promise<void>;
}
