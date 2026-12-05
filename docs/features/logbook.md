---
feature: logbook
title: Personal logbook summary
status: released
since: 0.5.0
task: 016, 022
summary: A signed-in surfer sees their own totals (sessions, minutes, spots, pollution reports), the last 12 months, their favourite spot and latest sessions - motivation to keep logging.
endpoints: GET /v1/surf-sessions/mine/summary
---

# Personal logbook summary

## Overview

The brief asks to motivate surfers before and after a session. `GET /surf-sessions/mine/summary` gives the
caller (any signed-in role) a read-only view of their own data only: no other user's figures, no ranking.

## Contract

- OpenAPI: `contracts/openapi/surf-sessions.yaml` 1.2.0 - operation `getMyLogbookSummary`.
- Error codes: `UNAUTHENTICATED` (401), `VALIDATION_FAILED` (422, any query parameter), `RATE_LIMITED` (429).

## How it works

- `GetLogbookSummaryUseCase` asks the repository for the totals and the months since the first day of the
  UTC month 11 months ago, then fills the 12 months (oldest first) with zeros where nothing was logged, and
  reads the 5 latest sessions with the existing `listOwned` keyset.
- Totals: sessions, minutes (sum of `duration_minutes`), distinct spots, sessions with a pollution level other
  than `none`, and the first session date. Favourite spot: most sessions, ties broken by the latest session.
- Off-season impact (task 022): `offSeasonSessions` / `offSeasonMinutes` count sessions started outside the
  official bathing season - UTC calendar months June to September (`src/domain/constants/bathingSeason.ts`), a
  Europe-wide approximation of the national seasons set under Directive 2006/7/EC. This is the data Surfrider
  lacks: summer-only monitoring misses it.
- Months are UTC calendar months (a session at 23:30 UTC on the last day counts in that month).
- `Cache-Control: no-store`; same rate limit as the other session routes (120 / minute / IP).

## Code map

| Layer | Files |
|---|---|
| Domain | `src/domain/interfaces/ISurfSessionRepository.ts` (`ILogbookTotals`, `summaryFor`) |
| Use cases | `src/use-cases/surf-sessions/queries/GetLogbookSummaryUseCase.ts` |
| Infrastructure | `src/infrastructure/repositories/PgSurfSessionRepository.ts` (`summaryFor`, 3 aggregate queries) |
| Interface | `src/interface/routes/surfSessionRoutes.ts`, `src/interface/controllers/SurfSessionController.ts` (`summary`), `src/docs/logbookDocs.ts` |
| Composition | `src/modules/surfSessionModule.ts` |

## Data

No new table. The queries use the existing `surf_sessions (user_id, started_at)` index.

## Configuration

None.

## Testing

- e2e `tests/e2e/surf-sessions.routes.test.ts`: 12 zero-filled months, owner scoping, 422 on query, 401.
- integration `tests/integration/PgSurfSessionRepository.test.ts`: totals, UTC month grouping, favourite spot,
  empty summary for another user.
