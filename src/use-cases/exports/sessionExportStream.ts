/**
 * LAYER    use-cases/exports
 * ROLE     Shared row-level export of surf sessions (task 008 platform CSV, task 011 organization CSV / GeoJSON),
 *          applying the anonymization rules of Q-007: no identifiers (a random pseudonym per user per export),
 *          times rounded down to the hour, no health data, an audit row once the export completed.
 * RULES    CSV cells are quoted and formula-neutralized. GeoJSON is a FeatureCollection of points at the spot
 *          coordinates with the same properties as the CSV columns. Streams batch by batch (bounded memory).
 */
import type { ExportFormat, ExportRow, IExportFilter, IExportRepository } from '../../domain/interfaces/IExportRepository';
import type { IIdGenerator } from '../../domain/interfaces/IIdGenerator';

export const EXPORT_COLUMNS = ['pseudonym', 'spotName', 'city', 'countryCode', 'adminAreaCode', 'lat', 'lng', 'startedAt', 'endedAt',
  'durationMinutes', 'swimmersCount', 'watermenCount', 'fishingBoatsCount', 'leisureBoatsCount', 'sailingBoatsCount', 'productsUsed',
  'pollutionLevel', 'pollutionTypes', 'reviewStatus'] as const;

type Cell = string | number | null;

function csvCell(value: Cell): string {
  if (value === null) return '';
  if (typeof value === 'number') return String(value);
  const safe = /^[=+@\t\r\n-]|^\s+[=+@-]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

function hour(value: Date): string {
  return new Date(Math.floor(value.getTime() / 3600000) * 3600000).toISOString();
}

function cells(row: ExportRow, pseudonym: string | null): Cell[] {
  const spot = row.spot;
  return [pseudonym, spot.name, spot.city, spot.countryCode, spot.adminAreaCode, spot.lat, spot.lng,
    hour(row.startedAt), hour(row.endedAt), row.durationMinutes, row.swimmersCount, row.watermenCount,
    row.fishingBoatsCount, row.leisureBoatsCount, row.sailingBoatsCount, row.productsUsed.join(';'),
    row.pollutionLevel, row.pollutionTypes.join(';'), row.reviewStatus];
}

function feature(values: Cell[], row: ExportRow): string {
  const properties = Object.fromEntries(EXPORT_COLUMNS.map((column, index) => [column, values[index] ?? null]));
  return JSON.stringify({ type: 'Feature', geometry: { type: 'Point', coordinates: [row.spot.lng, row.spot.lat] }, properties });
}

export interface ISessionExport {
  repository: IExportRepository;
  ids: IIdGenerator;
  filter: IExportFilter;
  format: ExportFormat;
  userId: string;
  organizationId: string | null;
}

export async function* streamSessionExport(job: ISessionExport): AsyncGenerator<string> {
  const pseudonyms = new Map<string, string>();
  let rowCount = 0;
  let batch = await job.repository.batch(job.filter);
  yield job.format === 'csv' ? `${EXPORT_COLUMNS.join(',')}\r\n` : '{"type":"FeatureCollection","features":[';
  while (batch.length) {
    for (const row of batch) {
      let pseudonym = row.userId === null ? null : pseudonyms.get(row.userId) ?? null;
      if (row.userId !== null && pseudonym === null) {
        pseudonym = job.ids.next();
        pseudonyms.set(row.userId, pseudonym);
      }
      const values = cells(row, pseudonym);
      if (job.format === 'csv') yield `${values.map(csvCell).join(',')}\r\n`;
      else yield `${rowCount === 0 ? '' : ','}\n${feature(values, row)}`;
      rowCount += 1;
    }
    batch = await job.repository.batch(job.filter, batch.at(-1));
  }
  if (job.format === 'geojson') yield '\n]}\n';
  await job.repository.audit({ userId: job.userId, organizationId: job.organizationId, format: job.format, filter: job.filter, rowCount });
}
