/**
 * LAYER    interface/presenters/terminal
 * ROLE     Terminal names for spots (task 028): a number (position in the /spots list, sorted by name) and a
 *          URL slug from the name ("Cote des Basques" -> cote-des-basques). A spot is found by number, slug,
 *          unique slug prefix or its web id (UUID), so /spots/<id> is the same URL on the web and in curl.
 * RULES    Slugs are unique in the list: a name used twice gets its city appended, then a counter.
 */
import type { Spot } from '../../../domain/entities/Spot';

export interface ISpotEntry {
  number: number;
  slug: string;
  spot: Spot;
}

export function slugify(text: string): string {
  const slug = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || 'spot';
}

export function indexSpots(spots: readonly Spot[]): ISpotEntry[] {
  const sorted = [...spots].sort((a, b) => a.name.localeCompare(b.name, 'fr') || a.city.localeCompare(b.city, 'fr') || a.id.localeCompare(b.id));
  const nameCounts = new Map<string, number>();
  for (const spot of sorted) nameCounts.set(slugify(spot.name), (nameCounts.get(slugify(spot.name)) ?? 0) + 1);
  const taken = new Set<string>();
  return sorted.map((spot, index) => {
    const base = slugify(spot.name);
    let slug = (nameCounts.get(base) ?? 0) > 1 ? `${base}-${slugify(spot.city)}` : base;
    for (let counter = 2; taken.has(slug); counter += 1) slug = `${base}-${counter}`;
    taken.add(slug);
    return { number: index + 1, slug, spot };
  });
}

export function findSpot(entries: readonly ISpotEntry[], key: string): ISpotEntry | undefined {
  const wanted = key.trim().toLowerCase();
  if (/^\d+$/.test(wanted)) return entries.find((entry) => entry.number === Number(wanted));
  const exact = entries.find((entry) => entry.slug === wanted || entry.spot.id === wanted);
  if (exact) return exact;
  const slug = slugify(wanted);
  const prefixed = entries.filter((entry) => entry.slug.startsWith(slug));
  return prefixed.length === 1 ? prefixed[0] : undefined;
}
