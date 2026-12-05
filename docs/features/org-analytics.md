---
feature: org-analytics
title: Organization analytics and exports
status: released
since: 0.5.0
task: 011, 023
summary: Organizations see anonymized aggregates of the sessions in their regions (activity, exposure, spots map, products, pollution, health groups of 5+) and download CSV / GeoJSON exports.
endpoints: GET /v1/orgs/{orgSlug}/analytics/summary, GET /v1/orgs/{orgSlug}/analytics/spots, GET /v1/orgs/{orgSlug}/analytics/exposure-by-month, GET /v1/orgs/{orgSlug}/analytics/products, GET /v1/orgs/{orgSlug}/analytics/pollution, GET /v1/orgs/{orgSlug}/analytics/health, GET /v1/orgs/{orgSlug}/exports/surf-sessions.csv, GET /v1/orgs/{orgSlug}/exports/surf-sessions.geojson, GET /v1/orgs/{orgSlug}/analytics/advocacy
---

# Organization analytics and exports

## Overview

This is what Surfrider asked for in the brief: "visualize and extract the data" on practice, exposure and
observations to support its advocacy for year-round water monitoring. Members of an organization (analysts and
admins; super admins too, audited) read aggregates over the surf sessions at spots in the organization's regions
(Q-006; `ngo_free` sees every region), for a date range of at most 2 years and an optional spot.

| Section | Content |
|---|---|
| `summary` | sessions, exposure minutes, active spots, contributors, average crowd (swimmers, watermen, fishing / leisure / sailing boats) |
| `spots` | per spot: coordinates, sessions, exposure, sessions with moderate/high pollution (map) |
| `exposure-by-month` | sessions and exposure per UTC month |
| `products` | sessions per product used that day (sunscreen, fuel, ...) |
| `pollution` | sessions per visible pollution level and type |
| `health` | check-in counts per month by symptom; months under 5 reports are suppressed (Q-007 rule 3) |

Exports `surf-sessions.csv` and `.geojson` stream the same anonymized rows as the platform export (task 008):
a random pseudonym per user per export, times rounded to the hour, no health data; GeoJSON places each row at its
spot. Every export is audited with the organization id (inside the tenant, RLS).

## Performance

Measured on the dev database with `npm run db:seed-load -- --sessions 150000` (2-year range, all regions and a
2-region filter): summary 161 / 224 ms, spots 63 / 46 ms, months 48 / 50 ms, products 43 / 43 ms, pollution
78 / 45 ms, health 65 / 87 ms (first call warmed). Index: `surf_sessions(started_at)` (migration
`20261204172306_analytics_started_at_index`). `npm run db:seed-load -- --clear` removes the synthetic rows.

## Code map

| Part | Files |
|---|---|
| Ports | `src/domain/interfaces/IAnalyticsRepository.ts`, `IExportRepository.ts` (filter with regions + spot) |
| Use cases | `src/use-cases/analytics/` (`analyticsScope.ts`, `GetOrganizationAnalyticsUseCase`, `ExportOrganizationSessionsUseCase`), `src/use-cases/exports/sessionExportStream.ts` |
| Adapters | `PgAnalyticsRepository.ts` (tagged-template SQL), `sessionScope.ts` (region rule), `PgExportRepository.ts` |
| HTTP | `analyticsRoutes.ts`, `AnalyticsController.ts`, `streamDownload.ts`, `analyticsSchemas.ts` |
| Script | `scripts/seedLoadData.ts` (`npm run db:seed-load`) |

## Testing

e2e `tests/e2e/org-analytics.routes.test.ts` (404 on every route for non-members, regions passed, range rules,
health suppression, CSV / GeoJSON anonymization and audit); integration `tests/integration/PgAnalyticsRepository.test.ts`
(every aggregate, region variants, spot filter, export batch, tenant audit).

## Advocacy report (task 023)

`GET /orgs/{orgSlug}/analytics/advocacy?year=YYYY` (`GetAdvocacyReportUseCase`) is the year-round evidence
Surfrider brings to its EU advocacy: summer-only bathing-water monitoring misses the off-season.

- Same visibility as the dashboard (membership 404, regions, 402 when a paid subscription is canceled).
- The year is split at the bathing season - UTC months June to September (`src/domain/constants/bathingSeason.ts`,
  a Europe-wide approximation of the national seasons under Directive 2006/7/EC): sessions, exposure minutes,
  distinct contributors, pollution reports and types per half, the off-season shares, 12 months, and the five
  spots with the most off-season sessions.
- Pollution reports exclude moderator-rejected sessions.
- Health per half sums only months with at least 5 reports (the dashboard rule, so nothing can be subtracted
  from the dashboard to reveal a suppressed month), and a half below 5 is suppressed as a whole.
- Repository: `seasonMonths`, `contributorsBySeason`, `topOffSeasonSpots` in `PgAnalyticsRepository`.
- Tests: e2e `tests/e2e/org-analytics.routes.test.ts` (advocacy block), integration
  `tests/integration/PgAnalyticsRepository.test.ts` (season split, rejected excluded, regions).
