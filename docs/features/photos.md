---
feature: photos
title: Pollution photos
status: released
since: 0.5.0
task: 015
summary: Session owners attach up to 3 browser-compressed pollution photos (WebP/JPEG, <= 300 kB) stored in Postgres; metadata is stripped, a byte budget caps storage, moderators of the region and super admins can view them.
endpoints: POST /v1/surf-sessions/{id}/photos, GET /v1/surf-sessions/{id}/photos, GET /v1/photos/{photoId}, DELETE /v1/photos/{photoId}
---

# Pollution photos

## Overview

ADR 0010: photos live in Postgres (`session_photos`, bytea), no object storage.

- **Upload** (`POST /surf-sessions/{id}/photos`, owner only, raw body `image/webp` or `image/jpeg`, <= 300 kB ->
  413 `PAYLOAD_TOO_LARGE`): the magic bytes must match the declared type and the header must parse (pure
  parser `domain/services/imageInspection.ts`), each side <= 2000 px, else 422. JPEG APP1 (Exif / XMP) and
  APP13 (IPTC) segments and WebP `EXIF` / `XMP ` chunks are stripped before storage, so no GPS position is
  kept even from a hand-made request. At most 3 per session (409 `CONFLICT`); above the global budget
  `PHOTO_STORAGE_BUDGET_MB` -> 409 `PHOTO_STORAGE_FULL` and the warn log `photos.budget_reached`. Limit and
  budget are checked inside the insert transaction under an advisory lock.
- **Moderation:** a session with a photo enters the review queue (not_flagged -> unreviewed), also after an
  edit; the moderator queue lists the photo ids and URLs.
- **Viewing** (`GET /photos/{photoId}`): owner, super admins and moderators of the spot's region; everybody
  else gets the same 404 as for a missing photo. `Cache-Control: private, max-age=86400, immutable`, `ETag` =
  sha256 (304 on `If-None-Match`), `nosniff`, `inline`. `GET /surf-sessions/{id}/photos` lists metadata only.
- **Delete** (`DELETE /photos/{photoId}`): owner only (204).
- **GDPR:** the account export lists photo metadata per session; the purge deletes the user's photos while the
  anonymized sessions stay.

## Code map

| Part | Files |
|---|---|
| Domain | `domain/services/imageInspection.ts`, `domain/interfaces/IPhotoStore.ts`, `SurfSession.withPhotos` |
| Use cases | `use-cases/photos/` (Upload, Delete, ListSessionPhotos, ReadPhoto, `photoAccess.ts`) |
| Storage | `infrastructure/repositories/PgPhotoRepository.ts` (ADR "PgPhotoStore"), migration `session_photos` |
| HTTP | `PhotoController`, `photoRoutes.ts` (raw parser on the upload route only), `PhotoPresenter.ts`, `docs/photoDocs.ts` |
| Config | `PHOTO_STORAGE_BUDGET_MB` (`docs/configuration.md`) |

## Testing

`tests/unit/imageInspection.test.ts` with `tests/fixtures/images.ts` (JPEG / WebP carrying GPS Exif and XMP),
`tests/e2e/photos.routes.test.ts` (ADR acceptance: stripped bytes, 4th photo, 413, 422, budget 409, caching
headers + 304, access rules), `tests/integration/PgPhotoRepository.test.ts` (bytea round trip, limits, flag,
moderator view, export, purge). The local acceptance "hex check" is the unit test: the stored bytes do not
contain the fixture's `GPSLatitude` text nor the `Exif` / `EXIF` markers.
