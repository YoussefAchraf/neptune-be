---
feature: terminal
title: Terminal version (curl)
status: released
since: 0.6.0
task: 028
summary: The site answers command-line clients with Neptune as text on 80 columns - home, spots, one spot (forecast + water quality), alerts, help, an animated wave - and an anonymous pollution report that shows on the web map at once.
endpoints: GET /v1/terminal/, GET /v1/terminal/spots, GET /v1/terminal/spots/{spot}, GET /v1/terminal/signals, GET /v1/terminal/help, GET /v1/terminal/wave, POST /v1/terminal/spots/{spot}/report
---

# Terminal version (curl)

## Overview

`curl -sL <site>` returns Neptune as text instead of the web app: no HTML, 80 columns, UTF-8, ANSI colors
(switchable). It is the same application and the same data as the web app, served to another client: the
spot catalog, the 7-day forecast and the community water-quality signal. One action changes state: an
anonymous pollution report (`curl -d "type=debris" <site>/spots/<spot>/report`), counted at once in the
water-quality signal, so it shows on the terminal and on the web (map warning dot, spot page card).

## Contract

- OpenAPI: `contracts/openapi/terminal.yaml` 1.0.0 - `terminalHome`, `terminalSpots`, `terminalSpot`,
  `terminalSignals`, `terminalHelp`, `terminalWave`, `terminalReport`.
- Every answer is `text/plain; charset=utf-8`, `Cache-Control: no-store`, `Vary: Accept, User-Agent,
  Accept-Language`. Errors are text screens with their status: 404 (unknown path or spot), 422 (unknown
  pollution type), 429 (rate limited), 500.

## How it works

```mermaid
sequenceDiagram
  participant C as curl
  participant N as nginx (rt-fe)
  participant B as et-be /v1/terminal
  C->>N: GET / (User-Agent curl, Accept */*)
  N->>B: GET /v1/terminal/ (client detected)
  B-->>C: text/plain screen
  C->>N: POST /spots/3/report (type=debris)
  N->>B: POST /v1/terminal/spots/3/report
  B->>B: SubmitCommunityReportUseCase -> community_reports
  B-->>C: 201 receipt + updated signal
```

- **Client detection** is in the frontend (nginx `map`, same rule in the Vite dev server): User-Agent curl,
  wget, HTTPie, xh, PowerShell or empty, and an Accept header without `text/html`. Browsers always accept
  text/html, so they keep the web app on the same URL.
- **Screens** (`src/interface/presenters/terminal/`): pure functions from data to text. `ansi.ts` (colors,
  visible width, boxes, bars), `terminalText.ts` + `text/fr.json`, `text/en.json` (French default, `?lang=en`
  or `Accept-Language: en`), `terminalForecast.ts` (same shaping as the web spot page), `spotIndex.ts`,
  `terminalScreens.ts`, `terminalWave.ts`. A unit test renders every screen in both languages, with and
  without color, and checks the 80-column limit and the absence of HTML.
- **Spot names**: number in the `/spots` list (sorted by name), slug of the name (`cote-des-basques`; a name
  used twice gets its city), unique slug prefix, or the web id - so `/spots/<id>` is the same URL on both.
- **10-second rule**: the forecast read (Open-Meteo on a cache miss) is abandoned after 4 s and the screen
  says "forecast unavailable"; `/wave` streams 32 frames of 140 ms (about 4.5 s, `X-Accel-Buffering: no`),
  redrawn in place with cursor-up escapes, one still frame with `?color=0`.
- **Report**: `SubmitCommunityReportUseCase` checks the spot is verified and the types (1-3 distinct of
  debris / chemical / bacteriological; French and English words are mapped by `terminalSchemas.ts`), then
  stores a `CommunityReport` (spot, types, time - no user, IP address or text). `PgSpotSignalRepository`
  adds community reports to the recent and 30-day pollution counts, never to sessions or symptoms.
- **Abuse limits**: 5 reports per 10 minutes per client IP (in-memory limiter, the IP is never stored),
  60 screens per minute; reports leave the 72-hour map signal by themselves and are purged after 90 days.
  CSRF: `/v1/terminal/` is exempt (no cookie is read, conventions.md section 5).

## Code map

| Layer | Files |
|---|---|
| Domain | `src/domain/constants/communityReports.ts`, `src/domain/interfaces/ISpotSignalRepository.ts` |
| Use cases | `src/use-cases/spots/commands/SubmitCommunityReportUseCase.ts`, `PurgeCommunityReportsUseCase.ts`; reads reuse `ListSpotsUseCase`, `GetSpotForecastUseCase`, `GetSpotSignalUseCase`, `ListSpotSignalsUseCase` |
| Infrastructure | `src/infrastructure/repositories/PgSpotSignalRepository.ts` |
| Interface | `src/interface/routes/terminalRoutes.ts`, `src/interface/controllers/TerminalController.ts`, `src/interface/presenters/terminal/*`, `src/interface/validation/terminalSchemas.ts`, `src/interface/middlewares/csrfMiddleware.ts`, `src/docs/terminalDocs.ts` |
| Composition | `src/modules/terminalModule.ts`, `src/modules/healthCheckInModule.ts` (purge step) |

## Data

Table `community_reports` (migration `20261205141604_community_reports`): id, spot_id (FK spots, cascade),
types (`SessionPollutionType[]`), source, created_at; indexes (spot_id, created_at) and (created_at).
Daily jobs step `communityReports.purged` deletes rows older than 90 days.

## Configuration

None. `HEALTH_FEATURES_ENABLED` still decides whether the spot screen shows the symptoms block.

## Testing

- unit `tests/unit/terminal.test.ts` (layout helpers, slugs, forecast shaping, dictionaries parity, form
  parsing, every screen fits 80 columns without HTML, fr / en, with and without color).
- e2e `tests/e2e/terminal.routes.test.ts` (text/plain, lang / color, spot by number / slug / id, alerts,
  report without CSRF, 404 / 422 / 429 text screens, still wave, CSRF unchanged elsewhere).
- integration `tests/integration/PgSpotSignalRepository.test.ts` (community reports in the counts, purge).
- By hand: `curl -sL http://localhost:3000` with the Vite dev server, or the Docker stack.
