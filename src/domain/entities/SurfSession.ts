/**
 * LAYER    domain/entities
 * ROLE     Enforces session duration, exposure and moderation invariants.
 */
import type { ForecastHour } from './SpotForecast';
import { AppError } from '../errors/AppError';

export const PRODUCTS = ['sunscreen', 'perfume_deodorant', 'moisturizer', 'makeup', 'fuel', 'cigarettes', 'fertilizers_pesticides', 'paints', 'other'] as const;
export const POLLUTION_LEVELS = ['none', 'low', 'moderate', 'high'] as const;
export const POLLUTION_TYPES = ['debris', 'chemical', 'bacteriological'] as const;
export const CROWD_FIELDS = ['swimmersCount', 'watermenCount', 'fishingBoatsCount', 'leisureBoatsCount', 'sailingBoatsCount'] as const;
export type ReviewStatus = 'not_flagged' | 'unreviewed' | 'validated' | 'rejected';

export type SessionContent = Record<(typeof CROWD_FIELDS)[number], number | null> & {
  spotId: string;
  startedAt: Date;
  endedAt: Date;
  productsUsed: (typeof PRODUCTS)[number][];
  productsOther: string | null;
  pollutionLevel: (typeof POLLUTION_LEVELS)[number];
  pollutionTypes: (typeof POLLUTION_TYPES)[number][];
  notes: string | null;
};

export type SessionRecord = SessionContent & {
  id: string;
  userId: string | null;
  durationMinutes: number;
  forecastAtSession: ForecastHour | null;
  reviewStatus: ReviewStatus;
  healthReminderSentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export class SurfSession {
  private constructor(readonly record: SessionRecord) {}

  static create(id: string, userId: string, content: SessionContent, forecastAtSession: ForecastHour | null, now: Date): SurfSession {
    return new SurfSession({ id, userId, ...content, ...SurfSession.validate(content, now), forecastAtSession,
      healthReminderSentAt: null, createdAt: now, updatedAt: now });
  }

  static hydrate(record: SessionRecord): SurfSession {
    return new SurfSession(record);
  }

  update(content: SessionContent, now: Date): SurfSession {
    return new SurfSession({ ...this.record, ...content, ...SurfSession.validate(content, now), updatedAt: now });
  }

  /** A session with a pollution photo is reviewed even when its levels alone would not flag it (task 015). */
  withPhotos(photoCount: number): SurfSession {
    return photoCount > 0 && this.record.reviewStatus === 'not_flagged' ? new SurfSession({ ...this.record, reviewStatus: 'unreviewed' }) : this;
  }

  private static validate(content: SessionContent, now: Date): { durationMinutes: number; reviewStatus: ReviewStatus } {
    const fields: Record<string, string> = {};
    const start = content.startedAt.getTime();
    const end = content.endedAt.getTime();
    const durationMinutes = (end - start) / 60000;
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 720 || end > now.getTime() + 300000) fields['endTime'] = 'validation.endTime';
    if (!Number.isFinite(start) || start < now.getTime() - 30 * 86400000) fields['startTime'] = 'validation.startTime';
    for (const field of CROWD_FIELDS) {
      const count = content[field];
      if (count !== null && (!Number.isInteger(count) || count < 0 || count > 10000)) fields[field] = 'validation.count';
    }
    if (content.productsUsed.some((value) => !PRODUCTS.includes(value)) || new Set(content.productsUsed).size !== content.productsUsed.length) fields['productsUsed'] = 'validation.productsUsed';
    if (content.productsUsed.includes('other') ? !content.productsOther?.trim() || content.productsOther.length > 100 : content.productsOther !== null) fields['productsOther'] = 'validation.productsOther';
    if (!POLLUTION_LEVELS.includes(content.pollutionLevel)) fields['pollutionLevel'] = 'validation.pollutionLevel';
    if ((content.pollutionLevel === 'none') !== (content.pollutionTypes.length === 0) || content.pollutionTypes.some((value) => !POLLUTION_TYPES.includes(value)) || new Set(content.pollutionTypes).size !== content.pollutionTypes.length) fields['pollutionTypes'] = 'validation.pollutionTypes';
    if (content.notes !== null && content.notes.length > 500) fields['notes'] = 'validation.notes';
    if (Object.keys(fields).length) throw AppError.validation(fields);
    const flagged = content.pollutionLevel === 'moderate' || content.pollutionLevel === 'high' || content.pollutionTypes.some((type) => type === 'chemical' || type === 'bacteriological');
    return { durationMinutes, reviewStatus: flagged ? 'unreviewed' : 'not_flagged' };
  }
}
