/**
 * TEST E2E  Owner-scoped Surf Sessions HTTP operations.
 */
import request from 'supertest';
import type { Spot } from '../../src/domain/entities/Spot';
import type { SurfSession } from '../../src/domain/entities/SurfSession';
import { buildTestApp } from '../helpers/buildTestApp';

const spotId = '00000000-0000-4000-8000-000000000991';
const path = '/v1/surf-sessions';
const input = { spotId, date: '2025-12-31', startTime: '13:00', endTime: '14:00', productsUsed: [], pollutionLevel: 'none', pollutionTypes: [] };

function fixture() {
  const { app, deps, clock } = buildTestApp();
  const entries: SurfSession[] = [];
  const spot: Spot = { id: spotId, name: 'Beach', city: 'Town', countryCode: 'FR', adminAreaCode: '64', lat: 43, lng: -1,
    timezone: 'Europe/Paris', seabed: 'sand', breakType: 'beach', status: 'verified', submittedBy: null, verifiedBy: null,
    createdAt: clock.now(), updatedAt: clock.now() };
  jest.spyOn(deps.repositories.spotReads, 'findVerifiedById').mockResolvedValue(spot);
  const repository = deps.repositories.surfSessions;
  jest.spyOn(repository, 'create').mockImplementation(async (session) => { entries.unshift(session); });
  jest.spyOn(repository, 'findOwned').mockImplementation(async (userId, id) => entries.find(({ record }) => record.userId === userId && record.id === id) ?? null);
  jest.spyOn(repository, 'updateOwned').mockImplementation(async (userId, session) => {
    const index = entries.findIndex(({ record }) => record.id === session.record.id && record.userId === userId);
    if (index < 0) return false;
    entries[index] = session;
    return true;
  });
  jest.spyOn(repository, 'listOwned').mockImplementation(async (userId, limit, cursor) => entries.filter(({ record }) =>
    record.userId === userId && (!cursor || record.startedAt < cursor.startedAt || (record.startedAt.getTime() === cursor.startedAt.getTime() && record.id < cursor.id))).slice(0, limit));
  return { http: request(app), cookie: (userId: string) => [`accessToken=${  deps.accessTokens.sign({ userId, platformRole: 'waterman' })}`, 'csrfToken=test'] };
}

it('creates, paginates, reads and patches owned sessions', async () => {
  const { http, cookie } = fixture();
  const auth = cookie('owner');
  const ids: string[] = [];
  for (let i = 0; i < 3; i += 1) {
    const response = await http.post(path).set('Cookie', auth).set('X-CSRF-Token', 'test').send(input).expect(201);
    expect(response.body.session).toMatchObject({ startedAt: '2025-12-31T12:00:00.000Z', durationMinutes: 60 });
    ids.unshift(response.body.session.id);
  }
  const first = await http.get(`${path  }/mine`).set('Cookie', auth).query({ limit: 2 }).expect(200);
  expect(first.body.items.map(({ id }: { id: string }) => id)).toEqual(ids.slice(0, 2));
  const last = await http.get(`${path  }/mine`).set('Cookie', auth).query({ limit: 2, cursor: first.body.nextCursor }).expect(200);
  expect(last.body.items.map(({ id }: { id: string }) => id)).toEqual(ids.slice(2));
  expect(last.body.nextCursor).toBeNull();
  const detail = `${path  }/${  ids[0]}`;
  await http.get(detail).set('Cookie', auth).expect(200);
  const edit = await http.patch(detail).set('Cookie', auth).set('X-CSRF-Token', 'test').send({ endTime: '14:30' }).expect(200);
  expect(edit.body.session.durationMinutes).toBe(90);
  await http.get(detail).set('Cookie', cookie('other')).expect(404);
  await http.patch(detail).set('Cookie', cookie('other')).set('X-CSRF-Token', 'test').send({ notes: 'Denied' }).expect(404);
});

it('enforces authentication, CSRF and strict shapes', async () => {
  const { http, cookie } = fixture();
  await http.get(`${path  }/mine`).expect(401);
  await http.post(path).set('Cookie', cookie('owner')).send(input).expect(403);
  const bad = await http.post(path).set('Cookie', cookie('owner')).set('X-CSRF-Token', 'test').send({ ...input, durationMinutes: 12 }).expect(422);
  expect(bad.body).toMatchObject({ code: 'VALIDATION_FAILED' });
  await http.get(`${path  }/mine`).set('Cookie', cookie('owner')).query({ cursor: 'invalid' }).expect(422);
});

it('returns the logbook summary scoped to the caller, with 12 zero-filled months', async () => {
  const { http, cookie } = fixture();
  const auth = cookie('owner');
  await http.post(path).set('Cookie', auth).set('X-CSRF-Token', 'test').send(input).expect(201);
  const summary = await http.get(`${path}/mine/summary`).set('Cookie', auth).expect(200);
  expect(summary.headers['cache-control']).toBe('no-store');
  expect(summary.body.summary.byMonth).toHaveLength(12);
  expect(summary.body.summary.byMonth[0]).toEqual({ month: '2025-02', sessions: 0, minutes: 0 });
  expect(summary.body.summary.byMonth[11]).toEqual({ month: '2026-01', sessions: 0, minutes: 0 });
  expect(summary.body.summary.recent).toHaveLength(1);
  expect(summary.body.summary).toMatchObject({ offSeasonSessions: 0, offSeasonMinutes: 0 });
  expect((await http.get(`${path}/mine/summary`).set('Cookie', cookie('stranger')).expect(200)).body.summary.recent).toEqual([]);
  await http.get(`${path}/mine/summary`).set('Cookie', auth).query({ extra: 1 }).expect(422);
  await http.get(`${path}/mine/summary`).expect(401);
});
