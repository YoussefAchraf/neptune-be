/**
 * TEST E2E  Spot submissions and moderation over HTTP (task 014, ROADMAP local acceptance): a waterman suggests a
 * spot, a moderator of its region approves it and a moderator of another region neither sees nor decides it;
 * flagged reports are validated without user identity; super admins manage moderators; keyset pages.
 */
import request from 'supertest';
import type { PlatformRole } from '../../src/domain/constants/roles';
import { User } from '../../src/domain/entities/User';
import type { IReviewedSession } from '../../src/domain/interfaces/IModerationRepository';
import { buildTestApp } from '../helpers/buildTestApp';

const WATERMAN = '00000000-0000-4000-8000-0000000000a1';
const BASQUE_MOD = '00000000-0000-4000-8000-0000000000b1';
const SPANISH_MOD = '00000000-0000-4000-8000-0000000000c1';
const ROOT = '00000000-0000-4000-8000-0000000000d1';

const submission = { name: 'La Piste', city: 'Capbreton', countryCode: 'fr', adminAreaCode: '40', lat: 43.6512345, lng: -1.4456789,
  timezone: 'Europe/Paris', seabed: 'sand', breakType: 'beach' };

async function fixture() {
  const testApp = buildTestApp();
  const { deps, store, clock, moderation } = testApp;
  const people: [string, string, PlatformRole][] = [[WATERMAN, 'wat@example.com', 'waterman'], [BASQUE_MOD, 'basque@example.com', 'moderator'],
    [SPANISH_MOD, 'spain@example.com', 'moderator'], [ROOT, 'root@example.com', 'super_admin']];
  for (const [id, email, platformRole] of people) await store.save(User.create({ id, email, passwordHash: 'x', displayName: email.split('@')[0] ?? email, platformRole, now: clock.now() }));
  await moderation.replaceRegions(BASQUE_MOD, [{ countryCode: 'FR', adminAreaCode: '40' }, { countryCode: 'FR', adminAreaCode: '64' }]);
  await moderation.replaceRegions(SPANISH_MOD, [{ countryCode: 'ES', adminAreaCode: '*' }]);
  const cookie = (userId: string, platformRole: PlatformRole) => [`accessToken=${deps.accessTokens.sign({ userId, platformRole })}`, 'csrfToken=t'];
  return {
    ...testApp,
    http: request(testApp.app),
    waterman: cookie(WATERMAN, 'waterman'),
    basque: cookie(BASQUE_MOD, 'moderator'),
    spanish: cookie(SPANISH_MOD, 'moderator'),
    root: cookie(ROOT, 'super_admin'),
  };
}

const write = (test: request.Test, cookie: string[]) => test.set('Cookie', cookie).set('X-CSRF-Token', 't');

it('lets a waterman suggest a spot that only a moderator of its region approves', async () => {
  const { http, waterman, basque, spanish, moderation } = await fixture();
  const created = await write(http.post('/v1/spots'), waterman).send(submission).expect(201);
  const spot = created.body.spot;
  expect(spot).toMatchObject({ name: 'La Piste', countryCode: 'FR', adminAreaCode: '40', lat: 43.65123, lng: -1.44568, status: 'pending' });
  expect(JSON.stringify(created.body)).not.toContain(WATERMAN);
  expect(moderation.spots[0]?.submittedBy).toBe(WATERMAN);

  await write(http.post('/v1/spots'), waterman).send(submission).expect(409);
  await write(http.post('/v1/spots'), waterman).send({ ...submission, name: 'Other', timezone: 'Mars/Olympus' }).expect(422);
  await http.post('/v1/spots').set('Cookie', waterman).send({ ...submission, name: 'No csrf' }).expect(403);
  await http.get('/v1/spots/submissions').expect(401);

  const mine = await http.get('/v1/spots/submissions').set('Cookie', waterman).expect(200);
  expect(mine.body.items.map((item: { id: string; status: string }) => [item.id, item.status])).toEqual([[spot.id, 'pending']]);

  await http.get('/v1/moderation/spots').set('Cookie', waterman).expect(403);
  expect((await http.get('/v1/moderation/spots').set('Cookie', spanish).expect(200)).body.items).toEqual([]);
  await write(http.post(`/v1/moderation/spots/${spot.id}/approve`), spanish).expect(404);
  expect((await http.get('/v1/moderation/spots').set('Cookie', basque).expect(200)).body.items.map((item: { id: string }) => item.id)).toEqual([spot.id]);

  const approved = await write(http.post(`/v1/moderation/spots/${spot.id}/approve`), basque).expect(200);
  expect(approved.body.spot.status).toBe('verified');
  expect(moderation.spots[0]).toMatchObject({ status: 'verified', verifiedBy: BASQUE_MOD });
  await write(http.post(`/v1/moderation/spots/${spot.id}/reject`), basque).expect(409);
  expect((await http.get('/v1/moderation/spots').query({ status: 'verified' }).set('Cookie', basque).expect(200)).body.items).toHaveLength(1);
});

it('queues flagged reports by region, without user identity, and validates each once', async () => {
  const { http, basque, spanish, root, moderation, clock } = await fixture();
  const report = (id: string, adminAreaCode: string, countryCode = 'FR'): IReviewedSession => ({
    id, startedAt: clock.now(), endedAt: clock.now(), createdAt: new Date(clock.now().getTime() + Number(id.slice(-1)) * 1000),
    pollutionLevel: 'high', pollutionTypes: ['chemical'], notes: 'oily film', reviewStatus: 'unreviewed',
    spot: { id: '00000000-0000-4000-8000-00000000e001', name: 'Spot', city: 'City', countryCode, adminAreaCode }, photoIds: [],
  });
  moderation.sessions.push(report('00000000-0000-4000-8000-0000000f0001', '64'), report('00000000-0000-4000-8000-0000000f0002', '40'),
    report('00000000-0000-4000-8000-0000000f0003', '20', 'ES'));

  const first = await http.get('/v1/moderation/surf-sessions').query({ limit: 1 }).set('Cookie', basque).expect(200);
  expect(first.body.items.map((item: { id: string }) => item.id)).toEqual(['00000000-0000-4000-8000-0000000f0001']);
  expect(Object.keys(first.body.items[0]).sort()).toEqual(['createdAt', 'endedAt', 'id', 'notes', 'photos', 'pollutionLevel', 'pollutionTypes', 'reviewStatus', 'spot', 'startedAt']);
  const second = await http.get('/v1/moderation/surf-sessions').query({ limit: 1, cursor: first.body.nextCursor }).set('Cookie', basque).expect(200);
  expect(second.body.items.map((item: { id: string }) => item.id)).toEqual(['00000000-0000-4000-8000-0000000f0002']);
  expect(second.body.nextCursor).toBeNull();
  await http.get('/v1/moderation/surf-sessions').query({ cursor: 'not-a-cursor' }).set('Cookie', basque).expect(422);

  await write(http.post('/v1/moderation/surf-sessions/00000000-0000-4000-8000-0000000f0001/validate'), spanish).expect(404);
  const validated = await write(http.post('/v1/moderation/surf-sessions/00000000-0000-4000-8000-0000000f0001/validate'), basque).expect(200);
  expect(validated.body.surfSession.reviewStatus).toBe('validated');
  await write(http.post('/v1/moderation/surf-sessions/00000000-0000-4000-8000-0000000f0001/reject'), basque).expect(409);
  await write(http.post('/v1/moderation/surf-sessions/00000000-0000-4000-8000-0000000f0003/reject'), spanish).expect(200);

  expect((await http.get('/v1/moderation/surf-sessions').set('Cookie', root).expect(200)).body.items).toHaveLength(1);
  expect((await http.get('/v1/moderation/scope').set('Cookie', root).expect(200)).body).toEqual({ allRegions: true, regions: [] });
  expect((await http.get('/v1/moderation/scope').set('Cookie', spanish).expect(200)).body).toEqual({ allRegions: false, regions: [{ countryCode: 'ES', adminAreaCode: '*' }] });
});

it('lets only super admins assign and remove moderators', async () => {
  const { http, root, basque, store, moderation } = await fixture();
  const regions = [{ countryCode: 'pt', adminAreaCode: '11' }, { countryCode: 'PT', adminAreaCode: '11' }];
  await write(http.post('/v1/admin/moderators'), basque).send({ email: 'wat@example.com', regions }).expect(403);
  const created = await write(http.post('/v1/admin/moderators'), root).send({ email: 'WAT@example.com', regions }).expect(200);
  expect(created.body.moderator).toEqual({ userId: WATERMAN, email: 'wat@example.com', displayName: 'wat', regions: [{ countryCode: 'PT', adminAreaCode: '11' }] });
  expect((await store.findById(WATERMAN))?.platformRole).toBe('moderator');
  expect((await http.get('/v1/admin/moderators').set('Cookie', root).expect(200)).body.items).toHaveLength(3);

  await write(http.put(`/v1/admin/moderators/${WATERMAN}/regions`), root).send({ regions: [] }).expect(200);
  expect((await store.findById(WATERMAN))?.platformRole).toBe('waterman');
  expect(await moderation.regionsOf(WATERMAN)).toEqual([]);
  await write(http.put(`/v1/admin/moderators/${ROOT}/regions`), root).send({ regions }).expect(409);
  await write(http.post('/v1/admin/moderators'), root).send({ email: 'nobody@example.com', regions }).expect(404);
  await write(http.post('/v1/admin/moderators'), root).send({ email: 'wat@example.com', regions: [] }).expect(422);
});
