/**
 * TEST E2E  Health check-ins and daily jobs over HTTP (task 009): public flags, consent grant/withdraw (withdraw
 * deletes past reports), pending list window, follow-up rules (consent, ownership, window, `none` alone, upsert),
 * CSRF, the feature flag (404 everywhere when off) and the jobs route (token, idempotent reminders).
 */
import request from 'supertest';
import { HEALTH_CONSENT_VERSION } from '../../src/domain/constants/health';
import { User } from '../../src/domain/entities/User';
import { buildTestApp } from '../helpers/buildTestApp';
import type { ITestAppOptions } from '../helpers/buildTestApp';

const HOUR = 60 * 60 * 1000;
const JOBS_TOKEN = 'jobs-token-for-tests-0123456789abcdef';
const OWNER = '00000000-0000-4000-8000-0000000000a1';
const OTHER = '00000000-0000-4000-8000-0000000000b2';
const sessionId = (n: number): string => `00000000-0000-4000-8000-00000000c${String(n).padStart(3, '0')}`;

async function fixture(options: ITestAppOptions = {}) {
  const testApp = buildTestApp({ jobsToken: JOBS_TOKEN, ...options });
  const { deps, store, clock, health } = testApp;
  for (const [id, email] of [[OWNER, 'owner@example.com'], [OTHER, 'other@example.com']] as const) {
    const user = User.create({ id, email, passwordHash: 'x', displayName: id === OWNER ? 'Owner' : 'Other', now: clock.now() });
    user.markEmailVerified(clock.now());
    await store.save(user);
  }
  const now = clock.now().getTime();
  const ended = (hoursAgo: number) => ({ startedAt: new Date(now - (hoursAgo + 1) * HOUR), endedAt: new Date(now - hoursAgo * HOUR) });
  health.addSession({ id: sessionId(1), userId: OWNER, ...ended(25) });  // in the follow-up and reminder windows
  health.addSession({ id: sessionId(2), userId: OWNER, ...ended(2) });   // too recent for a follow-up
  health.addSession({ id: sessionId(3), userId: OWNER, ...ended(200) }); // older than 7 days
  health.addSession({ id: sessionId(4), userId: OTHER, ...ended(30) });  // someone else's
  const cookie = (userId: string) => [`accessToken=${deps.accessTokens.sign({ userId, platformRole: 'waterman' })}`, 'csrfToken=t'];
  return { ...testApp, http: request(testApp.app), owner: cookie(OWNER), other: cookie(OTHER) };
}

it('publishes the flags and the consent version', async () => {
  const on = await fixture();
  await on.http.get('/v1/features').expect(200, { health: true, healthConsentVersion: HEALTH_CONSENT_VERSION });
  const off = await fixture({ healthEnabled: false });
  await off.http.get('/v1/features').expect(200, { health: false, healthConsentVersion: null });
});

it('requires consent, then accepts one report per own session inside the window', async () => {
  const { http, owner, other } = await fixture();
  const put = (id: string, symptoms: string[], cookie = owner) => http.put(`/v1/health-follow-ups/${id}`).set('Cookie', cookie).set('X-CSRF-Token', 't').send({ symptoms });

  expect((await put(sessionId(1), ['otitis']).expect(403)).body.code).toBe('CONSENT_REQUIRED');
  await http.get('/v1/health-follow-ups/pending').set('Cookie', owner).expect(200, { consented: false, items: [] });

  await http.put('/v1/account/health-consent').set('Cookie', owner).set('X-CSRF-Token', 't').send({ consentVersion: 'old' }).expect(422);
  const granted = await http.put('/v1/account/health-consent').set('Cookie', owner).set('X-CSRF-Token', 't').send({ consentVersion: HEALTH_CONSENT_VERSION }).expect(200);
  expect(granted.body.user.healthConsent).toBe(true);

  const pending = await http.get('/v1/health-follow-ups/pending').set('Cookie', owner).expect(200);
  expect(pending.body).toMatchObject({ consented: true, items: [{ surfSessionId: sessionId(1), spotName: 'Hossegor' }] });
  expect(pending.body.items).toHaveLength(1);

  await put(sessionId(1), ['none', 'otitis']).expect(422);
  await put(sessionId(1), ['otitis', 'otitis']).expect(422);
  await put(sessionId(1), []).expect(422);
  await put(sessionId(2), ['none']).expect(422);
  await put(sessionId(3), ['none']).expect(422);
  await put(sessionId(4), ['none']).expect(404);
  await put(sessionId(1), ['otitis', 'skin_irritation']).expect(200);
  const replaced = await put(sessionId(1), ['none']).expect(200);
  expect(replaced.body.followUp).toMatchObject({ surfSessionId: sessionId(1), symptoms: ['none'] });
  await http.get('/v1/health-follow-ups/pending').set('Cookie', owner).expect(200, { consented: true, items: [] });

  // The other user has no consent and cannot touch the owner's session either.
  await put(sessionId(1), ['none'], other).expect(403);
});

it('withdrawal deletes every past report; CSRF and sign-in are required', async () => {
  const { http, owner, health } = await fixture();
  await http.put('/v1/account/health-consent').set('Cookie', owner).send({ consentVersion: HEALTH_CONSENT_VERSION }).expect(403);
  await http.put('/v1/account/health-consent').send({ consentVersion: HEALTH_CONSENT_VERSION }).expect(403);
  await http.put('/v1/account/health-consent').set('Cookie', ['csrfToken=t']).set('X-CSRF-Token', 't').send({ consentVersion: HEALTH_CONSENT_VERSION }).expect(401);
  await http.put('/v1/account/health-consent').set('Cookie', owner).set('X-CSRF-Token', 't').send({ consentVersion: HEALTH_CONSENT_VERSION }).expect(200);
  await http.put(`/v1/health-follow-ups/${sessionId(1)}`).set('Cookie', owner).set('X-CSRF-Token', 't').send({ symptoms: ['gastroenteritis'] }).expect(200);
  expect(health.followUps.size).toBe(1);

  await http.delete('/v1/account/health-consent').set('Cookie', owner).set('X-CSRF-Token', 't').expect(204);
  await http.delete('/v1/account/health-consent').set('Cookie', owner).set('X-CSRF-Token', 't').expect(204);
  expect(health.followUps.size).toBe(0);
  const whoami = await http.get('/v1/auth/whoami').set('Cookie', owner).expect(200);
  expect(whoami.body.user.healthConsent).toBe(false);
});

it('hides every health route when the flag is off', async () => {
  const { http, owner } = await fixture({ healthEnabled: false });
  await http.put('/v1/account/health-consent').set('Cookie', owner).set('X-CSRF-Token', 't').send({ consentVersion: HEALTH_CONSENT_VERSION }).expect(404);
  await http.delete('/v1/account/health-consent').set('Cookie', owner).set('X-CSRF-Token', 't').expect(404);
  await http.get('/v1/health-follow-ups/pending').set('Cookie', owner).expect(404);
  await http.put(`/v1/health-follow-ups/${sessionId(1)}`).set('Cookie', owner).set('X-CSRF-Token', 't').send({ symptoms: ['none'] }).expect(404);
});

it('runs the daily jobs only with the token and sends each reminder once', async () => {
  const { http, owner, accountMailer } = await fixture();
  await http.put('/v1/account/health-consent').set('Cookie', owner).set('X-CSRF-Token', 't').send({ consentVersion: HEALTH_CONSENT_VERSION }).expect(200);

  await http.post('/v1/internal/jobs/daily').expect(401);
  await http.post('/v1/internal/jobs/daily').set('Authorization', 'Bearer wrong-token').expect(401);
  const first = await http.post('/v1/internal/jobs/daily').set('Authorization', `Bearer ${JOBS_TOKEN}`).expect(200);
  expect(first.body.report).toMatchObject({ healthReminders: 1, healthRemindersFailed: 0 });
  expect(accountMailer.sent.filter((mail) => mail.kind === 'healthReminder')).toEqual([{ kind: 'healthReminder', to: 'owner@example.com', locale: 'fr' }]);

  const second = await http.post('/v1/internal/jobs/daily').set('Authorization', `Bearer ${JOBS_TOKEN}`).expect(200);
  expect(second.body.report.healthReminders).toBe(0);
  expect(accountMailer.sent.filter((mail) => mail.kind === 'healthReminder')).toHaveLength(1);
});

it('refuses every jobs call when no token is configured', async () => {
  const { http } = await fixture({ jobsToken: null });
  await http.post('/v1/internal/jobs/daily').set('Authorization', 'Bearer ').expect(401);
  await http.post('/v1/internal/jobs/daily').set('Authorization', `Bearer ${JOBS_TOKEN}`).expect(401);
});
