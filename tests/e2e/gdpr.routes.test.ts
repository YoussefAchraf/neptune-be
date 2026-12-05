/**
 * TEST E2E  GDPR (task 013) through the real app: the account export (every section, no secrets, attachment,
 * 5 per hour), the deletion request (password check, last-admin 409, cookies cleared, refresh and sign-in
 * refused with ACCOUNT_DELETED, confirmation email) and the daily purge after 30 days (health check-ins and
 * membership gone, admin handed over, sessions kept without a user, idempotent).
 */
import request from 'supertest';
import { HealthFollowUp } from '../../src/domain/entities/HealthFollowUp';
import { buildTestApp } from '../helpers/buildTestApp';

const JOBS_TOKEN = 'jobs-token-for-tests-0123456789abcdef';
const ORG = '00000000-0000-4000-8000-00000000a001';
const OTHER = '00000000-0000-4000-8000-0000000000b2';
const registration = { email: 'ada@example.com', password: 'original-password', displayName: 'Ada', locale: 'en', ageConfirmed: true };

async function signedIn() {
  const testApp = buildTestApp({ jobsToken: JOBS_TOKEN });
  const agent = request.agent(testApp.app);
  await agent.post('/v1/account/register').send(registration).expect(202);
  const token = testApp.accountMailer.last()?.token as string;
  const verified = await agent.post('/v1/account/email-verification/confirm').send({ token }).expect(200);
  const cookies = verified.headers['set-cookie'] as unknown as string[];
  const csrf = cookies.find((cookie) => cookie.startsWith('csrfToken='))?.split(';')[0]?.slice('csrfToken='.length) as string;
  const userId = verified.body.user.id as string;
  const sessionCookies = cookies.map((cookie) => cookie.split(';')[0] as string);
  return { ...testApp, agent, csrf, userId, sessionCookies };
}

it('exports every section of the caller data as an attachment, without secrets, 5 times per hour', async () => {
  const { agent, health, organizations, userId, clock } = await signedIn();
  await organizations.create({ id: ORG, name: 'Surfrider', slug: 'surfrider', plan: 'ngo_free', subscriptionStatus: 'none', createdAt: clock.now() }, []);
  organizations.addMember(ORG, userId, 'analyst');
  await health.upsert(HealthFollowUp.fromPersistence({ id: 'f1', surfSessionId: 's1', userId, symptoms: ['otitis'], reportedAt: clock.now() }));

  const response = await agent.get('/v1/account/export').expect(200);
  expect(response.headers['content-disposition']).toBe('attachment; filename="neptune-account-export.json"');
  expect(response.headers['cache-control']).toBe('no-store');
  expect(Object.keys(response.body)).toEqual(['exportedAt', 'user', 'surfSessions', 'healthFollowUps', 'consents', 'emailVerifiedAt', 'organizationMembership', 'spotSubmissions']);
  expect(response.body.user).toMatchObject({ id: userId, email: 'ada@example.com', organization: { slug: 'surfrider', orgRole: 'analyst' } });
  expect(response.body.healthFollowUps).toEqual([{ surfSessionId: 's1', symptoms: ['otitis'], reportedAt: clock.now().toISOString() }]);
  expect(response.body.organizationMembership).toMatchObject({ organization: { name: 'Surfrider', slug: 'surfrider' }, orgRole: 'analyst' });
  expect(JSON.stringify(response.body)).not.toMatch(/hashed:|passwordHash|tokenHash/);
  for (let i = 0; i < 4; i += 1) await agent.get('/v1/account/export').expect(200);
  await agent.get('/v1/account/export').expect(429);
  await request((await signedIn()).app).get('/v1/account/export').expect(401);
});

it('schedules the deletion: password checked, cookies cleared, sessions and sign-in refused, email sent', async () => {
  const { agent, csrf, accountMailer, app, sessionCookies } = await signedIn();
  const wrong = await agent.post('/v1/account/deletion').set('X-CSRF-Token', csrf).send({ password: 'nope' }).expect(422);
  expect(wrong.body.details.fields).toEqual({ password: 'validation.currentPassword' });
  await agent.post('/v1/account/deletion').send({ password: registration.password }).expect(403);

  const done = await agent.post('/v1/account/deletion').set('X-CSRF-Token', csrf).set('Accept-Language', 'en-GB,en;q=0.9').send({ password: registration.password }).expect(202);
  expect((done.headers['set-cookie'] as unknown as string[]).some((cookie) => cookie.startsWith('refreshToken=;'))).toBe(true);
  expect(accountMailer.last()).toMatchObject({ kind: 'accountDeletionScheduled', to: 'ada@example.com', locale: 'en', token: '2026-01-31' });

  // The browser lost its cookies; a stolen copy of the old refresh cookie is refused too.
  await request(app).post('/v1/auth/refresh').set('Cookie', sessionCookies).set('X-CSRF-Token', csrf).expect(401);
  const login = await request(app).post('/v1/auth/login').send({ email: registration.email, password: registration.password }).expect(403);
  expect(login.body.code).toBe('ACCOUNT_DELETED');
  await request(app).post('/v1/auth/login').send({ email: registration.email, password: 'wrong-password' }).expect(401);
});

it('refuses the deletion of the last admin of an organization with other members', async () => {
  const { agent, csrf, organizations, userId, clock, store } = await signedIn();
  await organizations.create({ id: ORG, name: 'Basque Lab', slug: 'basque-lab', plan: 'pro', subscriptionStatus: 'active', createdAt: clock.now() }, []);
  organizations.addMember(ORG, userId, 'admin');
  await agent.post('/v1/account/deletion').set('X-CSRF-Token', csrf).send({ password: registration.password }).expect(202);
  expect((await store.findById(userId))?.isDeletionRequested).toBe(true);

  const second = await signedIn();
  await second.organizations.create({ id: ORG, name: 'Basque Lab', slug: 'basque-lab', plan: 'pro', subscriptionStatus: 'active', createdAt: second.clock.now() }, []);
  second.organizations.addMember(ORG, second.userId, 'admin');
  second.organizations.addMember(ORG, OTHER, 'analyst');
  const blocked = await second.agent.post('/v1/account/deletion').set('X-CSRF-Token', second.csrf).send({ password: registration.password }).expect(409);
  expect(blocked.body.code).toBe('CONFLICT');
});

it('purges the account 30 days later: data gone, admin handed over, sessions kept without a user', async () => {
  const { agent, csrf, app, clock, store, health, organizations, userId } = await signedIn();
  await organizations.create({ id: ORG, name: 'Basque Lab', slug: 'basque-lab', plan: 'pro', subscriptionStatus: 'active', createdAt: clock.now() }, []);
  organizations.addMember(ORG, userId, 'admin');
  organizations.addMember(ORG, OTHER, 'admin', new Date('2026-01-01T00:00:00Z'));
  health.sessions.push({ id: 's1', userId, spotId: 'spot', spotName: 'La Graviere', startedAt: clock.now(), endedAt: clock.now(), healthReminderSentAt: null });
  await health.upsert(HealthFollowUp.fromPersistence({ id: 'f1', surfSessionId: 's1', userId, symptoms: ['none'], reportedAt: clock.now() }));
  await agent.post('/v1/account/deletion').set('X-CSRF-Token', csrf).send({ password: registration.password }).expect(202);

  const jobs = () => request(app).post('/v1/internal/jobs/daily').set('Authorization', `Bearer ${JOBS_TOKEN}`).expect(200);
  clock.advance(29 * 86_400_000);
  expect((await jobs()).body.report).toMatchObject({ 'accountPurge.purged': 0 });
  expect(await store.findById(userId)).not.toBeNull();

  clock.advance(2 * 86_400_000);
  expect((await jobs()).body.report).toMatchObject({ 'accountPurge.purged': 1, 'accountPurge.failed': 0 });
  expect(await store.findById(userId)).toBeNull();
  expect(health.followUps.size).toBe(0);
  expect(organizations.members.map((row) => [row.userId, row.orgRole])).toEqual([[OTHER, 'admin']]);
  expect(health.sessions[0]?.userId).toBeNull();
  expect((await jobs()).body.report).toMatchObject({ 'accountPurge.purged': 0 });
});
