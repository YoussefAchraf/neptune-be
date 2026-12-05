/**
 * TEST E2E  Pollution photos over HTTP (task 015, ADR 0010 local acceptance): the owner uploads a JPEG carrying
 * GPS Exif and the stored bytes carry none; a 4th photo is refused; above 300 kB -> 413; type mismatch -> 422;
 * the budget -> 409 PHOTO_STORAGE_FULL; caching headers + 304; another user -> 404, a moderator of the region
 * sees it, of another region does not; only the owner deletes.
 */
import request from 'supertest';
import type { PlatformRole } from '../../src/domain/constants/roles';
import { SurfSession } from '../../src/domain/entities/SurfSession';
import { GPS_TEXT, jpegWithGps, webpWithGps } from '../fixtures/images';
import { buildTestApp } from '../helpers/buildTestApp';
import type { ITestAppOptions } from '../helpers/buildTestApp';

const OWNER = '00000000-0000-4000-8000-0000000000a1';
const OTHER = '00000000-0000-4000-8000-0000000000b1';
const BASQUE_MOD = '00000000-0000-4000-8000-0000000000c1';
const SPANISH_MOD = '00000000-0000-4000-8000-0000000000d1';
const SESSION = '00000000-0000-4000-8000-00000000f001';

function fixture(options: ITestAppOptions = {}) {
  const testApp = buildTestApp(options);
  const { deps, photos, moderation, clock } = testApp;
  const at = clock.now();
  const session = SurfSession.hydrate({ id: SESSION, userId: OWNER, spotId: '00000000-0000-4000-8000-00000000e001', startedAt: at, endedAt: at,
    durationMinutes: 60, swimmersCount: null, watermenCount: null, fishingBoatsCount: null, leisureBoatsCount: null, sailingBoatsCount: null,
    productsUsed: [], productsOther: null, pollutionLevel: 'low', pollutionTypes: ['debris'], notes: null, forecastAtSession: null,
    reviewStatus: 'not_flagged', healthReminderSentAt: null, createdAt: at, updatedAt: at });
  jest.spyOn(deps.repositories.surfSessions, 'findOwned').mockImplementation(async (userId, id) => (userId === OWNER && id === SESSION ? session : null));
  photos.sessions.set(SESSION, { ownerId: OWNER, spot: { countryCode: 'FR', adminAreaCode: '64' } });
  void moderation.replaceRegions(BASQUE_MOD, [{ countryCode: 'FR', adminAreaCode: '64' }]);
  void moderation.replaceRegions(SPANISH_MOD, [{ countryCode: 'ES', adminAreaCode: '*' }]);
  moderation.sessions.push({ id: SESSION, startedAt: at, endedAt: at, createdAt: at, pollutionLevel: 'low', pollutionTypes: ['debris'], notes: null,
    reviewStatus: 'unreviewed', spot: { id: '00000000-0000-4000-8000-00000000e001', name: 'Grande Plage', city: 'Biarritz', countryCode: 'FR', adminAreaCode: '64' }, photoIds: [] });
  const cookie = (userId: string, platformRole: PlatformRole = 'waterman') => [`accessToken=${deps.accessTokens.sign({ userId, platformRole })}`, 'csrfToken=t'];
  const upload = (body: Buffer, type = 'image/jpeg', who = cookie(OWNER)) =>
    request(testApp.app).post(`/v1/surf-sessions/${SESSION}/photos`).set('Cookie', who).set('X-CSRF-Token', 't').set('Content-Type', type).send(body);
  return { ...testApp, http: request(testApp.app), cookie, upload };
}

it('stores the owner photo without its metadata and serves it with caching headers', async () => {
  const { http, upload, cookie, photos } = fixture();
  const input = jpegWithGps();
  const created = await upload(input).expect(201);
  expect(created.body.photo).toMatchObject({ surfSessionId: SESSION, mimeType: 'image/jpeg', width: 1280, height: 960, url: `/v1/photos/${created.body.photo.id}` });
  const stored = photos.rows[0]?.data ?? Buffer.alloc(0);
  expect(stored.length).toBeLessThan(input.length);
  expect(stored.includes(Buffer.from(GPS_TEXT))).toBe(false);
  expect(photos.flagged.has(SESSION)).toBe(true);

  const image = await http.get(created.body.photo.url).set('Cookie', cookie(OWNER)).buffer(true).parse((res, done) => {
    const parts: Buffer[] = [];
    res.on('data', (part: Buffer) => parts.push(part));
    res.on('end', () => done(null, Buffer.concat(parts)));
  }).expect(200);
  expect(image.headers['content-type']).toBe('image/jpeg');
  expect(image.headers['cache-control']).toBe('private, max-age=86400, immutable');
  expect(image.headers['x-content-type-options']).toBe('nosniff');
  expect(Buffer.compare(image.body as Buffer, stored)).toBe(0);
  await http.get(created.body.photo.url).set('Cookie', cookie(OWNER)).set('If-None-Match', image.headers['etag'] as string).expect(304);

  const list = await http.get(`/v1/surf-sessions/${SESSION}/photos`).set('Cookie', cookie(OWNER)).expect(200);
  expect(list.body.items).toHaveLength(1);
  expect(JSON.stringify(list.body)).not.toContain('data');
});

it('refuses a 4th photo, oversized bodies, type mismatches and strangers', async () => {
  const { http, upload, cookie } = fixture();
  for (let index = 0; index < 3; index += 1) await upload(index === 1 ? webpWithGps() : jpegWithGps(), index === 1 ? 'image/webp' : 'image/jpeg').expect(201);
  expect((await upload(jpegWithGps()).expect(409)).body.code).toBe('CONFLICT');
  expect((await upload(Buffer.concat([jpegWithGps(), Buffer.alloc(310 * 1024)])).expect(413)).body.code).toBe('PAYLOAD_TOO_LARGE');
  expect((await upload(webpWithGps(), 'image/jpeg').expect(422)).body.code).toBe('VALIDATION_FAILED');
  await upload(Buffer.from('<svg/>'), 'image/svg+xml').expect(422);
  await upload(jpegWithGps(2400, 1000)).expect(422);
  await upload(jpegWithGps(), 'image/jpeg', cookie(OTHER)).expect(404);
  await http.get(`/v1/surf-sessions/${SESSION}/photos`).set('Cookie', cookie(OTHER)).expect(404);
});

it('answers PHOTO_STORAGE_FULL once the budget is used', async () => {
  const { upload } = fixture({ photoBudgetBytes: 200 });
  await upload(jpegWithGps()).expect(201);
  expect((await upload(jpegWithGps()).expect(409)).body.code).toBe('PHOTO_STORAGE_FULL');
});

it('shows photos to moderators of the region only and lets only the owner delete', async () => {
  const { http, upload, cookie } = fixture();
  const { body } = await upload(jpegWithGps()).expect(201);
  const url = body.photo.url as string;
  await http.get(url).set('Cookie', cookie(OTHER)).expect(404);
  await http.get(url).set('Cookie', cookie(BASQUE_MOD, 'moderator')).expect(200);
  await http.get(url).set('Cookie', cookie(SPANISH_MOD, 'moderator')).expect(404);
  await http.get(url).set('Cookie', cookie(OTHER, 'super_admin')).expect(200);
  expect((await http.get(`/v1/surf-sessions/${SESSION}/photos`).set('Cookie', cookie(BASQUE_MOD, 'moderator')).expect(200)).body.items).toHaveLength(1);
  await http.get(`/v1/surf-sessions/${SESSION}/photos`).set('Cookie', cookie(SPANISH_MOD, 'moderator')).expect(404);

  await http.delete(url).set('Cookie', cookie(BASQUE_MOD, 'moderator')).set('X-CSRF-Token', 't').expect(404);
  await http.delete(url).set('Cookie', cookie(OWNER)).set('X-CSRF-Token', 't').expect(204);
  await http.get(url).set('Cookie', cookie(OWNER)).expect(404);
});
