---
feature: moderation
title: Spot submissions and moderation
status: released
since: 0.5.0
task: 014
summary: Signed-in users suggest spots (pending until approved); moderators of a region approve spots and validate or reject flagged pollution reports, without seeing who reported them; super admins assign moderators to regions.
endpoints: POST /v1/spots, GET /v1/spots/submissions, GET /v1/moderation/scope, GET /v1/moderation/spots, POST /v1/moderation/spots/{id}/approve, POST /v1/moderation/spots/{id}/reject, GET /v1/moderation/surf-sessions, POST /v1/moderation/surf-sessions/{id}/validate, POST /v1/moderation/surf-sessions/{id}/reject, GET /v1/admin/moderators, POST /v1/admin/moderators, PUT /v1/admin/moderators/{userId}/regions
---

# Spot submissions and moderation

## Overview

- **Suggest a spot** (`POST /spots`, any signed-in user, 10 per hour): name, city, country, admin area,
  coordinates (kept to 5 decimals), IANA timezone, seabed, break type. The spot is `pending`: it is not on the
  public map until approved. Same (country, city, name) as any existing spot -> 409. `GET /spots/submissions`
  lists the caller's suggestions with their status.
- **Moderator regions** (Q-010 c): the same (countryCode, adminAreaCode) model as organization regions,
  `*` = the whole country. A moderator sees and decides only spots and reports of their regions (404 outside,
  like an unknown id); none assigned = an empty queue. Super admins see everything.
- **Spot queue** (`GET /moderation/spots?status=pending`, oldest first, keyset cursor): approve -> `verified`
  (the spot appears on the map, `verifiedBy` = moderator), reject -> `rejected`. Only a pending spot changes;
  a second decision is 409 (conditional update, so two moderators cannot both win).
- **Pollution reports** (Q-011): sessions with moderate/high pollution or chemical/bacteriological types are
  flagged `unreviewed` at logging time. `GET /moderation/surf-sessions` returns the report and its spot only -
  never the user id, email or name. Validate / reject changes `reviewStatus` only; the observation is never
  edited. Exports and analytics carry the review status.
- **Moderator management** (super admin): `POST /admin/moderators` `{email, regions}` makes the user a
  moderator; `PUT /admin/moderators/{userId}/regions` replaces the regions, and an empty list turns the user
  back into a waterman. Super admins themselves are never changed (409). The role reaches the access token at
  the next refresh (at most 15 minutes); regions are read from the database on every call, so removal is
  immediate.
- Every decision is logged (`moderation.spot_decided`, `moderation.session_reviewed`,
  `moderation.moderator_set`) with the moderator id, the action and the target id.

## Code map

| Part | Files |
|---|---|
| Domain | `domain/interfaces/IModerationRepository.ts`, `User.changePlatformRole`, `Spot` constants |
| Use cases | `use-cases/moderation/` (scope helper, SubmitSpot, DecideSpot, ReviewSession, AssignModerator, queues) |
| Storage | `infrastructure/repositories/PgModerationRepository.ts`, migration `moderator_regions` |
| HTTP | `ModerationController`, `moderationRoutes.ts`, `moderationSchemas.ts`, `ModerationPresenter.ts`, `docs/moderationDocs.ts` |
| Wiring | `modules/moderationModule.ts` (the submission router is mounted before the public spot router) |

## Testing

`tests/e2e/moderation.routes.test.ts` (ROADMAP acceptance: submit -> moderator of the region approves; another
region neither sees nor decides; flagged reports without identity; keyset pages; moderator management) and
`tests/integration/PgModerationRepository.test.ts` (region scope, duplicates, conditional decisions).
