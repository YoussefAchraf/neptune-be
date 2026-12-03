/**
 * LAYER    interface/presenters
 * ROLE     Surf sessions API.
 */
import type { SessionRecord, SurfSession } from '../../domain/entities/SurfSession';

type PublicSession = Omit<SessionRecord, 'userId' | 'createdAt' | 'updatedAt' | 'healthReminderSentAt' | 'startedAt' | 'endedAt'> & { startedAt: string; endedAt: string };

export function presentSession({ record }: SurfSession): PublicSession {
  const { id, spotId, startedAt, endedAt, durationMinutes, swimmersCount, watermenCount, fishingBoatsCount,
    leisureBoatsCount, sailingBoatsCount, productsUsed, productsOther, pollutionLevel, pollutionTypes, notes,
    forecastAtSession, reviewStatus } = record;
  return { id, spotId, startedAt: startedAt.toISOString(), endedAt: endedAt.toISOString(), durationMinutes,
    swimmersCount, watermenCount, fishingBoatsCount, leisureBoatsCount, sailingBoatsCount, productsUsed,
    productsOther, pollutionLevel, pollutionTypes, notes, forecastAtSession, reviewStatus };
}
