/**
 * LAYER    infrastructure/repositories (shared query helpers)
 * ROLE     The organization visibility rule (Q-006) as query filters, for exports (Prisma where) and analytics
 *          (SQL fragment): a session is visible when its spot's (countryCode, adminAreaCode) matches a region
 *          (`*` = whole country). `null` regions = everything; `[]` = nothing.
 * RULES    SQL is built with Prisma.sql / Prisma.join only (values are bound parameters, never concatenated).
 */
import type { IOrganizationRegion } from '../../domain/interfaces/IOrganizationRepository';
import { Prisma } from '../../generated/prisma/client';

const WHOLE_COUNTRY = '*';

export function spotRegionWhere(regions: readonly IOrganizationRegion[] | null): Prisma.SpotWhereInput {
  if (regions === null) return {};
  if (regions.length === 0) return { id: { in: [] } };
  return {
    OR: regions.map((region) =>
      region.adminAreaCode === WHOLE_COUNTRY ? { countryCode: region.countryCode } : { countryCode: region.countryCode, adminAreaCode: region.adminAreaCode },
    ),
  };
}

/** Boolean SQL over the alias `sp` (spots). */
export function spotRegionSql(regions: readonly IOrganizationRegion[] | null): Prisma.Sql {
  if (regions === null) return Prisma.sql`TRUE`;
  if (regions.length === 0) return Prisma.sql`FALSE`;
  const parts = regions.map((region) =>
    region.adminAreaCode === WHOLE_COUNTRY
      ? Prisma.sql`(sp.country_code = ${region.countryCode})`
      : Prisma.sql`(sp.country_code = ${region.countryCode} AND sp.admin_area_code = ${region.adminAreaCode})`,
  );
  return Prisma.sql`(${Prisma.join(parts, ' OR ')})`;
}
