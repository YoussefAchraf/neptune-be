/**
 * LAYER    use-cases/exports/queries
 * ROLE     Authorizes and streams pseudonymized observations with an audit record.
 */
import { AppError } from '../../../domain/errors/AppError';
import type { IAccessTokenClaims } from '../../../domain/interfaces/IAccessTokenService';
import type { IExportRepository } from '../../../domain/interfaces/IExportRepository';
import type { IIdGenerator } from '../../../domain/interfaces/IIdGenerator';

const COLUMNS = 'pseudonym,spotName,city,countryCode,adminAreaCode,lat,lng,startedAt,endedAt,durationMinutes,swimmersCount,watermenCount,fishingBoatsCount,leisureBoatsCount,sailingBoatsCount,productsUsed,pollutionLevel,pollutionTypes,reviewStatus';

function cell(value: string | number | null): string {
  if (value === null) return '';
  if (typeof value === 'number') return String(value);
  const safe = /^[=+@\t\r\n-]|^\s+[=+@-]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

function hour(value: Date): string {
  return new Date(Math.floor(value.getTime() / 3600000) * 3600000).toISOString();
}

export class ExportSessionsUseCase {
  constructor(private readonly repository: IExportRepository, private readonly ids: IIdGenerator) {}

  execute(actor: IAccessTokenClaims, from: Date, to: Date): AsyncIterable<string> {
    if (actor.platformRole !== 'super_admin') throw AppError.forbidden();
    const span = to.getTime() - from.getTime();
    if (!Number.isFinite(span) || span <= 0 || span > 366 * 86400000) throw AppError.validation({ to: 'validation.dateRange' });
    return this.stream(actor.userId, from, to);
  }

  private async *stream(userId: string, from: Date, to: Date): AsyncGenerator<string> {
    const pseudonyms = new Map<string, string>();
    let rowCount = 0;
    let batch = await this.repository.batch(from, to);
    yield `${COLUMNS}\r\n`;
    while (batch.length) {
      for (const row of batch) {
        let pseudonym = row.userId === null ? null : pseudonyms.get(row.userId) ?? null;
        if (row.userId !== null && pseudonym === null) {
          pseudonym = this.ids.next();
          pseudonyms.set(row.userId, pseudonym);
        }
        const spot = row.spot;
        const cells = [pseudonym, spot.name, spot.city, spot.countryCode, spot.adminAreaCode, spot.lat, spot.lng,
          hour(row.startedAt), hour(row.endedAt), row.durationMinutes, row.swimmersCount, row.watermenCount,
          row.fishingBoatsCount, row.leisureBoatsCount, row.sailingBoatsCount, row.productsUsed.join(';'),
          row.pollutionLevel, row.pollutionTypes.join(';'), row.reviewStatus];
        yield `${cells.map(cell).join(',')}\r\n`;
        rowCount += 1;
      }
      batch = await this.repository.batch(from, to, batch.at(-1));
    }
    await this.repository.audit(userId, from, to, rowCount);
  }
}
