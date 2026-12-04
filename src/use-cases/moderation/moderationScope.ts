/**
 * LAYER    use-cases/moderation
 * ROLE     Who may moderate what (task 014, domain-model.md access matrix): super admins every region,
 *          moderators only their regions (none assigned = nothing), everybody else 403.
 * RULES    The role comes from the access token; the regions are read from the database on every call, so a
 *          moderator whose regions were removed loses access at once (the token role follows on refresh).
 */
import { AppError } from '../../domain/errors/AppError';
import type { IAccessTokenClaims } from '../../domain/interfaces/IAccessTokenService';
import type { IModerationCursor, IModerationRepository, IModeratorRegion, ModerationScope } from '../../domain/interfaces/IModerationRepository';

export const MAX_MODERATOR_REGIONS = 50;

export async function moderationScope(actor: IAccessTokenClaims, moderation: IModerationRepository): Promise<ModerationScope> {
  if (actor.platformRole === 'super_admin') return null;
  if (actor.platformRole !== 'moderator') throw AppError.forbidden('Moderators only');
  return moderation.regionsOf(actor.userId);
}

/** Whether a spot region is inside a scope (null = every region, `*` = the whole country). */
export function inScope(scope: ModerationScope, spot: IModeratorRegion): boolean {
  if (scope === null) return true;
  return scope.some((region) => region.countryCode === spot.countryCode && (region.adminAreaCode === '*' || region.adminAreaCode === spot.adminAreaCode));
}

/** Uppercase, no duplicates, at most MAX_MODERATOR_REGIONS (same shape as organization regions, Q-010 c). */
export function normalizeModeratorRegions(regions: readonly IModeratorRegion[]): IModeratorRegion[] {
  const unique = new Map<string, IModeratorRegion>();
  for (const region of regions) {
    const value = { countryCode: region.countryCode.toUpperCase(), adminAreaCode: region.adminAreaCode.toUpperCase() };
    unique.set(`${value.countryCode}:${value.adminAreaCode}`, value);
  }
  if (unique.size > MAX_MODERATOR_REGIONS) throw AppError.validation({ regions: 'validation.tooManyRegions' });
  return [...unique.values()];
}

export interface IQueuePage<T> {
  items: T[];
  next: IModerationCursor | null;
}

/** Keyset page: fetch limit + 1 rows, return the page and the cursor of its last row. */
export function page<T extends { id: string; createdAt: Date }>(rows: T[], limit: number): IQueuePage<T> {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return { items, next: rows.length > limit && last ? { id: last.id, createdAt: last.createdAt } : null };
}
