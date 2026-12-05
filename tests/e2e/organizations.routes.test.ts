/**
 * TEST E2E  Organizations over HTTP (task 010): super admin creates tenants and sets regions; invites (email
 * link token, seat limit, resend, revoke); acceptance (email must match, one organization per user, whoami
 * gains the organization); member roles with the >= 1 admin invariant; and the cross-tenant rule on EVERY
 * /orgs/{orgSlug} route: a member of A on B's slug gets the same 404 as an unknown slug.
 */
import request from 'supertest';
import type { PlatformRole } from '../../src/domain/constants/roles';
import { User } from '../../src/domain/entities/User';
import { buildTestApp } from '../helpers/buildTestApp';

const ROOT = '00000000-0000-4000-8000-0000000000f1';
const ALICE = '00000000-0000-4000-8000-0000000000a1'; // admin of surfrider
const BOB = '00000000-0000-4000-8000-0000000000b1'; // admin of ocean-lab
const CAROL = '00000000-0000-4000-8000-0000000000c1'; // no organization yet
const DAVE = '00000000-0000-4000-8000-0000000000d1'; // analyst of surfrider

async function fixture() {
  const testApp = buildTestApp();
  const { deps, store, clock } = testApp;
  const people: [string, string, PlatformRole][] = [
    [ROOT, 'root@example.com', 'super_admin'],
    [ALICE, 'alice@example.com', 'waterman'],
    [BOB, 'bob@example.com', 'waterman'],
    [CAROL, 'carol@example.com', 'waterman'],
    [DAVE, 'dave@example.com', 'waterman'],
  ];
  for (const [id, email, platformRole] of people) {
    const user = User.create({ id, email, passwordHash: 'x', displayName: email.split('@')[0] ?? 'x', platformRole, now: clock.now() });
    user.markEmailVerified(clock.now());
    await store.save(user);
  }
  const cookie = (userId: string, platformRole: PlatformRole = 'waterman') => [`accessToken=${deps.accessTokens.sign({ userId, platformRole })}`, 'csrfToken=t'];
  const http = request(testApp.app);
  const root = cookie(ROOT, 'super_admin');
  const created = async (name: string, slug: string, plan: string) =>
    (await http.post('/v1/admin/organizations').set('Cookie', root).set('X-CSRF-Token', 't').send({ name, slug, plan, regions: [] }).expect(201)).body.organization;
  const surfrider = await created('Surfrider', 'surfrider', 'pro');
  const oceanLab = await created('Ocean Lab', 'ocean-lab', 'enterprise');
  testApp.organizations.addMember(surfrider.id, ALICE, 'admin');
  testApp.organizations.addMember(surfrider.id, DAVE, 'analyst');
  testApp.organizations.addMember(oceanLab.id, BOB, 'admin');
  return { ...testApp, http, root, alice: cookie(ALICE), bob: cookie(BOB), carol: cookie(CAROL), dave: cookie(DAVE), surfrider, oceanLab };
}

const write = (test: request.Test, cookie: string[]) => test.set('Cookie', cookie).set('X-CSRF-Token', 't');

describe('super admin', () => {
  it('creates organizations (unique slug, plan region limits) and lists them with seats', async () => {
    const { http, root, alice } = await fixture();
    await write(http.post('/v1/admin/organizations'), root).send({ name: 'Dup', slug: 'surfrider', plan: 'pro', regions: [] }).expect(409);
    await write(http.post('/v1/admin/organizations'), root).send({ name: 'Bad', slug: 'Bad Slug', plan: 'pro' }).expect(422);
    await write(http.post('/v1/admin/organizations'), alice).send({ name: 'Mine', slug: 'mine', plan: 'pro' }).expect(403);
    const tooMany = await write(http.post('/v1/admin/organizations'), root)
      .send({ name: 'Two', slug: 'two', plan: 'pro', regions: [{ countryCode: 'FR', adminAreaCode: '64' }, { countryCode: 'FR', adminAreaCode: '40' }] })
      .expect(422);
    expect(tooMany.body.code).toBe('VALIDATION_FAILED');

    const list = await http.get('/v1/admin/organizations').set('Cookie', root).expect(200);
    expect(list.body.items.map((item: { slug: string }) => item.slug).sort()).toEqual(['ocean-lab', 'surfrider']);
    expect(list.body.items.find((item: { slug: string }) => item.slug === 'surfrider').seats).toEqual({ used: 2, limit: 5 });
    await http.get('/v1/admin/organizations').set('Cookie', alice).expect(403);
  });

  it('sets regions within the plan limit, normalized to upper case', async () => {
    const { http, root } = await fixture();
    const saved = await write(http.put('/v1/admin/organizations/surfrider/regions'), root).send({ regions: [{ countryCode: 'fr', adminAreaCode: '64' }] }).expect(200);
    expect(saved.body.regions).toEqual([{ countryCode: 'FR', adminAreaCode: '64' }]);
    await write(http.put('/v1/admin/organizations/unknown/regions'), root).send({ regions: [] }).expect(404);
  });
});

describe('organization shell and members', () => {
  it('shows the organization to its members with their role and seats', async () => {
    const { http, alice, dave } = await fixture();
    const shell = await http.get('/v1/orgs/surfrider').set('Cookie', alice).expect(200);
    expect(shell.body.organization).toMatchObject({ slug: 'surfrider', plan: 'pro', myRole: 'admin', canManage: true, seats: { used: 2, limit: 5 } });
    expect(shell.body.organization).not.toHaveProperty('stripeCustomerId');
    expect((await http.get('/v1/orgs/surfrider').set('Cookie', dave).expect(200)).body.organization).toMatchObject({ myRole: 'analyst', canManage: false });
    const members = await http.get('/v1/orgs/surfrider/members').set('Cookie', dave).expect(200);
    expect(members.body.members.map((member: { email: string }) => member.email)).toEqual(['alice@example.com', 'dave@example.com']);
    expect(members.body.invites).toEqual([]);
  });

  it('answers the same 404 for an unknown slug and for a member of another organization, on every route', async () => {
    const { http, bob } = await fixture();
    const routes: [string, (path: string) => request.Test][] = [
      ['/v1/orgs/surfrider', (p) => http.get(p)],
      ['/v1/orgs/surfrider/members', (p) => http.get(p)],
      [`/v1/orgs/surfrider/members/${ALICE}`, (p) => write(http.patch(p), bob).send({ orgRole: 'analyst' })],
      [`/v1/orgs/surfrider/members/${ALICE}`, (p) => write(http.delete(p), bob)],
      ['/v1/orgs/surfrider/invites', (p) => write(http.post(p), bob).send({ email: 'x@example.com', orgRole: 'analyst', locale: 'en' })],
      [`/v1/orgs/surfrider/invites/${ALICE}`, (p) => write(http.delete(p), bob)],
    ];
    for (const [path, call] of routes) {
      const crossTenant = await call(path).set('Cookie', bob).set('X-CSRF-Token', 't');
      const unknown = await call(path.replace('surfrider', 'no-such-org')).set('Cookie', bob).set('X-CSRF-Token', 't');
      expect([path, crossTenant.status, crossTenant.body.code]).toEqual([path, 404, 'NOT_FOUND']);
      expect(unknown.body).toEqual(crossTenant.body);
    }
    await http.get('/v1/orgs/surfrider').expect(401);
  });

  it('lets a super admin in (audited), and keeps at least one admin', async () => {
    const { http, root, alice, dave } = await fixture();
    expect((await http.get('/v1/orgs/surfrider').set('Cookie', root).expect(200)).body.organization).toMatchObject({ myRole: null, canManage: true });

    await write(http.patch(`/v1/orgs/surfrider/members/${ALICE}`), dave).send({ orgRole: 'analyst' }).expect(403);
    const demoted = await write(http.patch(`/v1/orgs/surfrider/members/${ALICE}`), alice).send({ orgRole: 'analyst' }).expect(409);
    expect(demoted.body.code).toBe('CONFLICT');
    await write(http.delete(`/v1/orgs/surfrider/members/${ALICE}`), alice).expect(409);

    const promoted = await write(http.patch(`/v1/orgs/surfrider/members/${DAVE}`), alice).send({ orgRole: 'admin' }).expect(200);
    expect(promoted.body.member).toMatchObject({ userId: DAVE, orgRole: 'admin' });
    await write(http.patch(`/v1/orgs/surfrider/members/${ALICE}`), alice).send({ orgRole: 'analyst' }).expect(200);
    await write(http.delete(`/v1/orgs/surfrider/members/${ALICE}`), alice).expect(204);
    await http.get('/v1/orgs/surfrider').set('Cookie', alice).expect(404);
    await write(http.patch(`/v1/orgs/surfrider/members/${ALICE}`), dave).send({ orgRole: 'admin' }).expect(404);
  });
});

describe('invites', () => {
  it('invites by email, then the invitee accepts and whoami shows the organization', async () => {
    const { http, alice, carol, accountMailer } = await fixture();
    const invited = await write(http.post('/v1/orgs/surfrider/invites'), alice).send({ email: 'Carol@Example.com', orgRole: 'analyst', locale: 'fr' }).expect(201);
    expect(invited.body.invite).toMatchObject({ email: 'carol@example.com', orgRole: 'analyst' });
    expect(invited.body.invite).not.toHaveProperty('tokenHash');
    const mail = accountMailer.last();
    expect(mail).toMatchObject({ kind: 'organizationInvite', to: 'carol@example.com', locale: 'fr' });

    const members = await http.get('/v1/orgs/surfrider/members').set('Cookie', alice).expect(200);
    expect(members.body.invites).toHaveLength(1);

    const accepted = await write(http.post('/v1/org-invites/accept'), carol).send({ token: mail?.token }).expect(200);
    expect(accepted.body.user.organization).toMatchObject({ slug: 'surfrider', name: 'Surfrider', orgRole: 'analyst' });
    expect((await http.get('/v1/auth/whoami').set('Cookie', carol).expect(200)).body.user.organization).toMatchObject({ slug: 'surfrider' });
    await write(http.post('/v1/org-invites/accept'), carol).send({ token: mail?.token }).expect(400);
  });

  it('refuses a token sent to another address, a second organization and unknown tokens', async () => {
    const { http, alice, bob, carol, accountMailer } = await fixture();
    await write(http.post('/v1/orgs/surfrider/invites'), alice).send({ email: 'bob@example.com', orgRole: 'analyst', locale: 'en' }).expect(201);
    const forBob = accountMailer.last()?.token;
    await write(http.post('/v1/org-invites/accept'), carol).send({ token: forBob }).expect(403);
    const second = await write(http.post('/v1/org-invites/accept'), bob).send({ token: forBob }).expect(409);
    expect(second.body.code).toBe('CONFLICT');
    const bad = await write(http.post('/v1/org-invites/accept'), carol).send({ token: 'x'.repeat(43) }).expect(400);
    expect(bad.body.code).toBe('TOKEN_INVALID');
    await http.post('/v1/org-invites/accept').set('Cookie', carol).send({ token: forBob }).expect(403); // CSRF
  });

  it('counts pending invites as seats (SEAT_LIMIT_REACHED), allows a resend and a revoke, and expires tokens', async () => {
    const { http, alice, dave, carol, accountMailer, clock } = await fixture();
    const invite = (email: string, cookie = alice) => write(http.post('/v1/orgs/surfrider/invites'), cookie).send({ email, orgRole: 'analyst', locale: 'en' });
    await invite('x@example.com', dave).expect(403);
    await invite('alice@example.com').expect(409);
    for (const name of ['p1', 'p2', 'p3']) await invite(`${name}@example.com`).expect(201);
    const full = await invite('p4@example.com').expect(409);
    expect(full.body.code).toBe('SEAT_LIMIT_REACHED');
    await invite('p1@example.com').expect(201); // resend replaces, no new seat

    const listed = await http.get('/v1/orgs/surfrider/members').set('Cookie', alice).expect(200);
    expect(listed.body.invites).toHaveLength(3);
    const p1 = listed.body.invites.find((row: { email: string }) => row.email === 'p1@example.com');
    await write(http.delete(`/v1/orgs/surfrider/invites/${p1.id}`), alice).expect(204);
    await write(http.delete(`/v1/orgs/surfrider/invites/${p1.id}`), alice).expect(404);
    await invite('carol@example.com').expect(201);
    const token = accountMailer.last()?.token;
    clock.advance(8 * 24 * 3600 * 1000);
    await write(http.post('/v1/org-invites/accept'), carol).send({ token }).expect(400);
  });
});
