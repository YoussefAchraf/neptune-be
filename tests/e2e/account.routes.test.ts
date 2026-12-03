/**
 * TEST E2E  Account HTTP contract through the real app and in-memory adapters.
 */
import request from 'supertest';
import { buildTestApp } from '../helpers/buildTestApp';

const registration = { email: 'ada@example.com', password: 'original-password', displayName: 'Ada', locale: 'en', ageConfirmed: true };
const emailBody = { email: registration.email, locale: 'en' };
const accepted = { status: 'accepted' };

function mailToken(app: ReturnType<typeof buildTestApp>): string {
  const token = app.accountMailer.last()?.token;
  if (!token) throw new Error('Expected an email token');
  return token;
}

describe('account routes', () => {
  it('uses the same 202 envelope for existing and unknown addresses', async () => {
    const app = buildTestApp();
    const http = request(app.app);
    await http.post('/v1/account/register').send(registration).expect(202, accepted);
    await http.post('/v1/account/register').send(registration).expect(202, accepted);
    for (const path of ['/email-verification', '/password-reset']) {
      await http.post(`/v1/account${  path}`).send(emailBody).expect(202, accepted);
      await http.post(`/v1/account${  path}`).send({ ...emailBody, email: 'unknown@example.com' }).expect(202, accepted);
    }
  });

  it('signs in on verification and rejects reused and unknown tokens', async () => {
    const app = buildTestApp();
    const agent = request.agent(app.app);
    await agent.post('/v1/account/register').send(registration).expect(202);
    const token = mailToken(app);
    const verified = await agent.post('/v1/account/email-verification/confirm').send({ token }).expect(200);
    expect(verified.body).toMatchObject({ user: { emailVerified: true } });
    await agent.get('/v1/auth/whoami').expect(200);
    for (const invalid of [token, 'A'.repeat(43)]) {
      const response = await agent.post('/v1/account/email-verification/confirm').send({ token: invalid }).expect(400);
      expect(response.body).toMatchObject({ code: 'TOKEN_INVALID' });
    }
  });

  it('rejects an expired reset token and revokes refresh sessions on successful reset', async () => {
    const app = buildTestApp();
    const agent = request.agent(app.app);
    await agent.post('/v1/account/register').send(registration).expect(202);
    const signedIn = await agent.post('/v1/account/email-verification/confirm').send({ token: mailToken(app) }).expect(200);
    const cookies = signedIn.headers['set-cookie'] as unknown as string[];
    const csrf = cookies.find((cookie) => cookie.startsWith('csrfToken='))?.split(';')[0]?.slice('csrfToken='.length);
    if (!csrf) throw new Error('Expected a CSRF cookie');
    await agent.patch('/v1/account').set('X-CSRF-Token', csrf).send({ homeRegion: 'Brittany' }).expect(200);
    await agent.put('/v1/account/password').set('X-CSRF-Token', csrf).send({ currentPassword: 'incorrect', newPassword: 'replacement-password' }).expect(422);
    await agent.post('/v1/account/password-reset').send(emailBody).expect(202);
    app.clock.advance(61 * 60 * 1000);
    const newPassword = 'replacement-password';
    const expired = await agent.post('/v1/account/password-reset/confirm').send({ token: mailToken(app), newPassword }).expect(400);
    expect(expired.body).toMatchObject({ code: 'TOKEN_INVALID' });
    await agent.post('/v1/account/password-reset').send(emailBody).expect(202);
    await agent.post('/v1/account/password-reset/confirm').send({ token: mailToken(app), newPassword }).expect(204);
    await agent.post('/v1/auth/refresh').set('X-CSRF-Token', csrf).expect(401);
    const login = await agent.post('/v1/auth/login').send({ email: registration.email, password: newPassword }).expect(200);
    const loginCookies = login.headers['set-cookie'] as unknown as string[];
    const freshCsrf = loginCookies.find((cookie) => cookie.startsWith('csrfToken='))?.split(';')[0]?.slice('csrfToken='.length);
    if (!freshCsrf) throw new Error('Expected a CSRF cookie');
    await agent.put('/v1/account/password').set('X-CSRF-Token', freshCsrf).send({ currentPassword: newPassword, newPassword: 'another-password' }).expect(204);
  });

  it('requires CSRF and authentication for profile and password writes', async () => {
    const http = request(buildTestApp().app);
    for (const send of [() => http.patch('/v1/account'), () => http.put('/v1/account/password')]) {
      await send().send({}).expect(403);
      await send().set('Cookie', 'csrfToken=test').set('X-CSRF-Token', 'test').send({}).expect(401);
    }
  });

  it('rejects unknown fields and limits requests by normalized email and IP', async () => {
    const http = request(buildTestApp().app);
    const bad = await http.post('/v1/account/register').send({ ...registration, extra: true }).expect(422);
    expect(bad.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await http.post('/v1/account/password-reset').send(emailBody).expect(202);
    }
    await http.post('/v1/account/email-verification').send({ ...emailBody, email: ' ADA@EXAMPLE.COM ' }).expect(429);
    for (let attempt = 0; attempt < 13; attempt += 1) {
      await http.post('/v1/account/password-reset').send({ ...emailBody, email: `person${  attempt  }@example.com` }).expect(202);
    }
    await http.post('/v1/account/password-reset').send({ ...emailBody, email: 'another@example.com' }).expect(429);
  });
});
