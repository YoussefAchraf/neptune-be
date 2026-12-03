import request from 'supertest';
import type { Response } from 'supertest';
import { makeUser } from '../fixtures/makeUser';
import { buildTestApp } from '../helpers/buildTestApp';
import type { ITestApp } from '../helpers/buildTestApp';

const PASSWORD = 'correct-horse';

async function addUser(t: ITestApp, email: string, state: { verified?: boolean; disabled?: boolean } = {}): Promise<string> {
  const user = makeUser({ email, displayName: 'Ada', passwordHash: `hashed:${PASSWORD}` });
  if (state.verified !== false) user.markEmailVerified(t.clock.now());
  if (state.disabled) user.disable(t.clock.now());
  await t.store.save(user);
  return user.id;
}

function setCookies(res: Response): string[] {
  const header = res.headers['set-cookie'] as unknown;
  return Array.isArray(header) ? (header as string[]) : [];
}

function cookie(res: Response, name: string): string | undefined {
  return setCookies(res).find((c) => c.startsWith(`${name}=`));
}

function cookieValue(res: Response, name: string): string {
  return cookie(res, name)?.split(';')[0]?.slice(name.length + 1) ?? '';
}

async function signIn(t: ITestApp, email = 'ada@example.com'): Promise<{ agent: ReturnType<typeof request.agent>; res: Response; csrf: string }> {
  const agent = request.agent(t.app);
  const res = await agent.post('/v1/auth/login').send({ email, password: PASSWORD });
  return { agent, res, csrf: cookieValue(res, 'csrfToken') };
}

describe('POST /v1/auth/login', () => {
  it('signs in: the auth.yaml User envelope and the three session cookies', async () => {
    const t = buildTestApp();
    const id = await addUser(t, 'ada@example.com');

    const { res } = await signIn(t, 'ada@example.com');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: {
        id,
        email: 'ada@example.com',
        displayName: 'Ada',
        platformRole: 'waterman',
        status: 'active',
        emailVerified: true,
        healthConsent: false,
        preferredSport: null,
        homeRegion: null,
        organization: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    });
    expect(cookie(res, 'accessToken')).toMatch(/HttpOnly/);
    expect(cookie(res, 'accessToken')).toMatch(/Path=\/;/);
    expect(cookie(res, 'accessToken')).toMatch(/SameSite=Lax/);
    expect(cookie(res, 'refreshToken')).toMatch(/HttpOnly/);
    expect(cookie(res, 'refreshToken')).toMatch(/Path=\/v1\/auth;/);
    expect(cookie(res, 'refreshToken')).toMatch(/SameSite=Strict/);
    expect(cookie(res, 'csrfToken')).not.toMatch(/HttpOnly/);
    expect(JSON.stringify(res.body)).not.toContain(cookieValue(res, 'refreshToken'));
  });

  it('answers the same 401 for an unknown email and a wrong password', async () => {
    const t = buildTestApp();
    await addUser(t, 'ada@example.com');
    const unknown = await request(t.app).post('/v1/auth/login').send({ email: 'nobody@example.com', password: PASSWORD });
    const wrong = await request(t.app).post('/v1/auth/login').send({ email: 'ada@example.com', password: 'wrong-password' });
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body).toEqual({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' });
    expect(wrong.body).toEqual(unknown.body);
    expect(setCookies(unknown)).toHaveLength(0);
  });

  it('answers 403 EMAIL_NOT_VERIFIED or FORBIDDEN only after a correct password', async () => {
    const t = buildTestApp();
    await addUser(t, 'new@example.com', { verified: false });
    await addUser(t, 'off@example.com', { disabled: true });
    const unverified = await request(t.app).post('/v1/auth/login').send({ email: 'new@example.com', password: PASSWORD });
    const disabled = await request(t.app).post('/v1/auth/login').send({ email: 'off@example.com', password: PASSWORD });
    expect([unverified.status, unverified.body.code]).toEqual([403, 'EMAIL_NOT_VERIFIED']);
    expect([disabled.status, disabled.body.code]).toEqual([403, 'FORBIDDEN']);
  });

  it('validates the body: 422 with field details, 400 for malformed JSON', async () => {
    const t = buildTestApp();
    for (const body of [{}, { email: 'not-an-email', password: PASSWORD }, { email: 'a@example.com', password: 'short' }, { email: 'a@example.com', password: PASSWORD, role: 'super_admin' }]) {
      const res = await request(t.app).post('/v1/auth/login').send(body);
      expect(res.status).toBe(422);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    }
    const malformed = await request(t.app).post('/v1/auth/login').set('Content-Type', 'application/json').send('{"email":');
    expect([malformed.status, malformed.body.code]).toEqual([400, 'VALIDATION_FAILED']);
  });

  it('rate limits failed attempts per IP: the 11th within 15 minutes is 429 with Retry-After', async () => {
    const t = buildTestApp();
    await addUser(t, 'ada@example.com');
    for (let i = 0; i < 3; i += 1) {
      expect((await request(t.app).post('/v1/auth/login').send({ email: 'ada@example.com', password: PASSWORD })).status).toBe(200);
    }
    for (let i = 0; i < 10; i += 1) {
      expect((await request(t.app).post('/v1/auth/login').send({ email: 'ada@example.com', password: 'wrong-password' })).status).toBe(401);
    }
    const limited = await request(t.app).post('/v1/auth/login').send({ email: 'ada@example.com', password: PASSWORD });
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({ error: 'Too many requests', code: 'RATE_LIMITED' });
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
  });
});

describe('GET /v1/auth/whoami', () => {
  it('is rate limited with the other session endpoints: the 101st auth request within 15 minutes is 429', async () => {
    const t = buildTestApp();
    for (let i = 0; i < 100; i += 1) {
      expect((await request(t.app).get('/v1/auth/whoami')).status).toBe(401);
    }
    const limited = await request(t.app).get('/v1/auth/whoami');
    expect([limited.status, limited.body.code]).toEqual([429, 'RATE_LIMITED']);
  });

  it('returns the signed-in user from the access cookie', async () => {
    const t = buildTestApp();
    await addUser(t, 'ada@example.com');
    const { agent, res: login } = await signIn(t);
    const res = await agent.get('/v1/auth/whoami');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(login.body);
  });

  it('answers 401 without a cookie, with a forged token, or once the user is disabled', async () => {
    const t = buildTestApp();
    const id = await addUser(t, 'ada@example.com');
    expect((await request(t.app).get('/v1/auth/whoami')).body).toEqual({ error: 'Authentication required', code: 'UNAUTHENTICATED' });
    expect((await request(t.app).get('/v1/auth/whoami').set('Cookie', 'accessToken=forged.jwt.value')).status).toBe(401);

    const { agent } = await signIn(t);
    const user = await t.store.findById(id);
    user?.disable(t.clock.now());
    if (user) await t.store.save(user);
    expect((await agent.get('/v1/auth/whoami')).status).toBe(401);
  });
});

describe('POST /v1/auth/refresh', () => {
  it('requires the CSRF header (403 CSRF_INVALID), then rotates every session cookie (204)', async () => {
    const t = buildTestApp();
    await addUser(t, 'ada@example.com');
    const { agent, res: login, csrf } = await signIn(t);

    const noCsrf = await agent.post('/v1/auth/refresh');
    expect([noCsrf.status, noCsrf.body.code]).toEqual([403, 'CSRF_INVALID']);
    const wrongCsrf = await agent.post('/v1/auth/refresh').set('X-CSRF-Token', `${csrf}x`);
    expect(wrongCsrf.status).toBe(403);

    const res = await agent.post('/v1/auth/refresh').set('X-CSRF-Token', csrf);
    expect(res.status).toBe(204);
    // The access JWT is re-signed (same claims within one second give the same JWT); the opaque tokens rotate.
    expect(cookieValue(res, 'accessToken')).not.toBe('');
    for (const name of ['refreshToken', 'csrfToken']) {
      expect(cookieValue(res, name)).not.toBe('');
      expect(cookieValue(res, name)).not.toBe(cookieValue(login, name));
    }
    expect((await agent.get('/v1/auth/whoami')).status).toBe(200);
  });

  it('answers 401 without a refresh cookie', async () => {
    const t = buildTestApp();
    const res = await request(t.app).post('/v1/auth/refresh').set('Cookie', 'csrfToken=abc').set('X-CSRF-Token', 'abc');
    expect([res.status, res.body.code]).toEqual([401, 'UNAUTHENTICATED']);
  });

  it('revokes the whole session when a rotated refresh token is replayed', async () => {
    const t = buildTestApp();
    await addUser(t, 'ada@example.com');
    const { agent, res: login, csrf } = await signIn(t);
    const stolen = cookieValue(login, 'refreshToken');
    const rotated = await agent.post('/v1/auth/refresh').set('X-CSRF-Token', csrf);
    expect(rotated.status).toBe(204);

    const replay = await request(t.app)
      .post('/v1/auth/refresh')
      .set('Cookie', [`refreshToken=${stolen}`, 'csrfToken=abc'])
      .set('X-CSRF-Token', 'abc');
    expect(replay.status).toBe(401);

    const legit = await agent.post('/v1/auth/refresh').set('X-CSRF-Token', cookieValue(rotated, 'csrfToken'));
    expect(legit.status).toBe(401);
  });
});

describe('POST /v1/auth/logout', () => {
  it('revokes the session and clears the three cookies on their own paths', async () => {
    const t = buildTestApp();
    await addUser(t, 'ada@example.com');
    const { agent, res: login, csrf } = await signIn(t);

    const res = await agent.post('/v1/auth/logout').set('X-CSRF-Token', csrf);
    expect(res.status).toBe(204);
    expect(cookie(res, 'accessToken')).toMatch(/^accessToken=;.*Path=\/;.*Expires=Thu, 01 Jan 1970/);
    expect(cookie(res, 'refreshToken')).toMatch(/^refreshToken=;.*Path=\/v1\/auth;/);
    expect(cookie(res, 'csrfToken')).toMatch(/^csrfToken=;/);

    const reuse = await request(t.app)
      .post('/v1/auth/refresh')
      .set('Cookie', [`refreshToken=${cookieValue(login, 'refreshToken')}`, 'csrfToken=abc'])
      .set('X-CSRF-Token', 'abc');
    expect(reuse.status).toBe(401);
  });

  it('is idempotent without a session, but still CSRF protected', async () => {
    const t = buildTestApp();
    const ok = await request(t.app).post('/v1/auth/logout').set('Cookie', 'csrfToken=abc').set('X-CSRF-Token', 'abc');
    expect(ok.status).toBe(204);
    const forged = await request(t.app).post('/v1/auth/logout');
    expect([forged.status, forged.body.code]).toEqual([403, 'CSRF_INVALID']);
  });
});
