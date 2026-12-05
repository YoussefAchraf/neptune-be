---
feature: spot-signal
title: Spot water-quality signal
status: released
since: 0.5.0
task: 021
summary: Public, anonymous community signal per verified spot - pollution reported in the last 72 hours, pollution and symptoms over 30 days (symptoms only from 5 reports) - plus the list of spots with recent reports for the map.
endpoints: GET /v1/spots/signals, GET /v1/spots/{spotId}/signal
---

# Spot water-quality signal

## Overview

Official EU bathing-water monitoring only runs in summer. Surfers' own reports give a year-round, community
signal: before paddling out a surfer sees "2 pollution reports in the last 72 h" on the spot, and every report
they log becomes visible (anonymously) to the next surfer - a reason to log and to open Neptune.

## Contract

- OpenAPI: `contracts/openapi/spots.yaml` 1.2.0 - `listSpotSignals`, `getSpotSignal`.
- Error codes: `NOT_FOUND` (unknown or unverified spot), `VALIDATION_FAILED`, `RATE_LIMITED`.

## How it works

- A **pollution report** is a surf session whose `pollution_level` is not `none`. Sessions a moderator
  **rejected** are never counted (validated and not-yet-reviewed ones are). Since task 028, an anonymous
  **community report** sent from the terminal (docs/features/terminal.md) also counts as a pollution report
  (recent, 30 days, types) - never as a surf session nor in symptom counts.
- `GET /spots/signals`: verified spots with at least one report in the last 72 hours (most recent first,
  at most 500) - the map badges.
- `GET /spots/{spotId}/signal`: recent reports (72 h) and latest report time; over 30 days the sessions
  logged, pollution reports and types; symptoms (otitis, gastroenteritis, skin irritation, none) **only from
  5 reports** (`suppressed: true` below, the analytics rule Q-007), and `health: null` while
  `HEALTH_FEATURES_ENABLED` is off.
- Public and anonymous: no user, session, note or photo; `Cache-Control: public, max-age=300`; the spot
  rate limit (120 / min / IP).

## Code map

| Layer | Files |
|---|---|
| Domain | `src/domain/interfaces/ISpotSignalRepository.ts` |
| Use cases | `src/use-cases/spots/queries/GetSpotSignalUseCase.ts`, `ListSpotSignalsUseCase.ts` |
| Infrastructure | `src/infrastructure/repositories/PgSpotSignalRepository.ts` |
| Interface | `src/interface/routes/spotRoutes.ts`, `src/interface/controllers/SpotController.ts`, `src/docs/spotSignalDocs.ts` |
| Composition | `src/modules/spotModule.ts` |

## Data

The queries use `surf_sessions (spot_id, started_at)`, `health_follow_ups` and, since task 028,
`community_reports (spot_id, created_at)`.

## Configuration

`HEALTH_FEATURES_ENABLED` (symptoms block on / off).

## Testing

- e2e `tests/e2e/spots.routes.test.ts` (window, suppression under 5, health off, 404).
- integration `tests/integration/PgSpotSignalRepository.test.ts` (72 h window, rejected excluded, unverified
  spots hidden, per-spot symptoms).
