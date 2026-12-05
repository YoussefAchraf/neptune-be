/**
 * TEST E2E  Organization billing over HTTP (task 012): membership (404) and admin (403) rules, ngo_free never
 * billed, the fake checkout that completes at once, the portal, and the Stripe webhook with REAL signatures
 * (the SDK's test header helper, StripeBillingGateway with test settings - no network): bad signature 422 VALIDATION_FAILED,
 * replayed event skipped, status transitions, and analytics paused once the subscription is canceled.
 */
import stripeSdk from 'stripe';
import request from 'supertest';
import { User } from '../../src/domain/entities/User';
import { StripeBillingGateway } from '../../src/infrastructure/services/StripeBillingGateway';
import { buildTestApp } from '../helpers/buildTestApp';
import type { ITestAppOptions } from '../helpers/buildTestApp';

const ADMIN = '00000000-0000-4000-8000-0000000000a1';
const ANALYST = '00000000-0000-4000-8000-0000000000a2';
const OUTSIDER = '00000000-0000-4000-8000-0000000000b1';
const PRO_ORG = '00000000-0000-4000-8000-00000000a001';
const NGO_ORG = '00000000-0000-4000-8000-00000000c001';
const WEBHOOK_SECRET = 'whsec_test_only_secret';
const PRICES = { pro: 'price_pro_test', enterprise: 'price_enterprise_test' };

async function fixture(options: ITestAppOptions = {}) {
  const testApp = buildTestApp(options);
  const { deps, store, clock, organizations } = testApp;
  for (const [id, email] of [[ADMIN, 'admin@example.com'], [ANALYST, 'analyst@example.com'], [OUTSIDER, 'out@example.com']] as const) {
    await store.save(User.create({ id, email, passwordHash: 'x', displayName: email, now: clock.now() }));
  }
  await organizations.create({ id: PRO_ORG, name: 'Basque Lab', slug: 'basque-lab', plan: 'pro', subscriptionStatus: 'none', createdAt: clock.now() }, [{ countryCode: 'FR', adminAreaCode: '64' }]);
  await organizations.create({ id: NGO_ORG, name: 'Surfrider', slug: 'surfrider', plan: 'ngo_free', subscriptionStatus: 'none', createdAt: clock.now() }, []);
  organizations.addMember(PRO_ORG, ADMIN, 'admin');
  organizations.addMember(PRO_ORG, ANALYST, 'analyst');
  organizations.addMember(NGO_ORG, OUTSIDER, 'admin');
  const cookie = (userId: string) => [`accessToken=${deps.accessTokens.sign({ userId, platformRole: 'waterman' })}`, 'csrfToken=t'];
  return { ...testApp, http: request(testApp.app), admin: cookie(ADMIN), analyst: cookie(ANALYST), outsider: cookie(OUTSIDER) };
}

const stripeGateway = () => new StripeBillingGateway({ secretKey: 'sk_test_offline', webhookSecret: WEBHOOK_SECRET, prices: PRICES });
const signer = new stripeSdk('sk_test_offline');

function signed(event: object): { body: string; signature: string } {
  const body = JSON.stringify(event);
  return { body, signature: signer.webhooks.generateTestHeaderString({ payload: body, secret: WEBHOOK_SECRET }) };
}

function subscriptionEvent(id: string, type: string, status: string, price = PRICES.pro) {
  return {
    id, object: 'event', type, api_version: '2026-11-18', created: 1, livemode: false, pending_webhooks: 0, request: null,
    data: { object: { id: 'sub_1', object: 'subscription', customer: 'cus_1', status, metadata: { organizationId: PRO_ORG }, items: { object: 'list', data: [{ id: 'si_1', price: { id: price } }] } } },
  };
}

it('shows billing to members, hides it from others, and lets only admins start sessions', async () => {
  const { http, admin, analyst, outsider } = await fixture();
  const view = await http.get('/v1/orgs/basque-lab/billing').set('Cookie', analyst).expect(200);
  expect(view.body.billing).toEqual({
    plan: 'pro', subscriptionStatus: 'none', seats: { used: 2, limit: 5 }, regionLimit: 1, dataAccess: true, hasBillingAccount: false,
    canManage: false, provider: 'fake', offers: [{ plan: 'pro', seats: 5, regions: 1 }, { plan: 'enterprise', seats: 25, regions: 10 }],
  });
  await http.get('/v1/orgs/basque-lab/billing').set('Cookie', outsider).expect(404);
  await http.get('/v1/orgs/basque-lab/billing').expect(401);
  await http.post('/v1/orgs/basque-lab/billing/checkout-session').set('Cookie', analyst).set('X-CSRF-Token', 't').send({ plan: 'pro' }).expect(403);
  await http.post('/v1/orgs/basque-lab/billing/portal-session').set('Cookie', analyst).set('X-CSRF-Token', 't').send({}).expect(403);
  await http.post('/v1/orgs/basque-lab/billing/checkout-session').set('Cookie', admin).set('X-CSRF-Token', 't').send({ plan: 'free' }).expect(422);
  await http.post('/v1/orgs/basque-lab/billing/portal-session').set('Cookie', admin).set('X-CSRF-Token', 't').send({}).expect(409);
  await http.post('/v1/orgs/surfrider/billing/checkout-session').set('Cookie', outsider).set('X-CSRF-Token', 't').send({ plan: 'pro' }).expect(409);
  expect((await http.get('/v1/orgs/surfrider/billing').set('Cookie', outsider).expect(200)).body.billing.offers).toEqual([]);
});

it('completes a fake checkout at once, then refuses a second subscription and opens the portal', async () => {
  const { http, admin, organizations } = await fixture();
  const checkout = await http.post('/v1/orgs/basque-lab/billing/checkout-session').set('Cookie', admin).set('X-CSRF-Token', 't').send({ plan: 'enterprise' }).expect(200);
  expect(checkout.body).toEqual({ url: 'http://localhost:3000/org/basque-lab/billing?checkout=success' });
  expect(organizations.organizations.find((row) => row.id === PRO_ORG)).toMatchObject({ plan: 'enterprise', subscriptionStatus: 'active' });
  const view = await http.get('/v1/orgs/basque-lab/billing').set('Cookie', admin).expect(200);
  expect(view.body.billing).toMatchObject({ plan: 'enterprise', seats: { used: 2, limit: 25 }, hasBillingAccount: true, canManage: true });
  await http.post('/v1/orgs/basque-lab/billing/checkout-session').set('Cookie', admin).set('X-CSRF-Token', 't').send({ plan: 'pro' }).expect(409);
  const portal = await http.post('/v1/orgs/basque-lab/billing/portal-session').set('Cookie', admin).set('X-CSRF-Token', 't').send({}).expect(200);
  expect(portal.body).toEqual({ url: 'http://localhost:3000/org/basque-lab/billing' });
});

it('refuses webhooks without a valid signature (and every webhook with the fake gateway)', async () => {
  const { http } = await fixture();
  const { body, signature } = signed(subscriptionEvent('evt_1', 'customer.subscription.updated', 'active'));
  await http.post('/v1/webhooks/stripe').set('Content-Type', 'application/json').set('Stripe-Signature', signature).send(body).expect(422);
  const real = await fixture({ billingGateway: stripeGateway() });
  await real.http.post('/v1/webhooks/stripe').set('Content-Type', 'application/json').send(body).expect(422);
  await real.http.post('/v1/webhooks/stripe').set('Content-Type', 'application/json').set('Stripe-Signature', signature).send(body.replace('active', 'canceled')).expect(422);
});

it('mirrors checkout and subscription events, skips replays and pauses analytics once canceled', async () => {
  const { http, admin, organizations, billing } = await fixture({ billingGateway: stripeGateway() });
  const post = (event: object) => {
    const { body, signature } = signed(event);
    return http.post('/v1/webhooks/stripe').set('Content-Type', 'application/json').set('Stripe-Signature', signature).send(body);
  };
  const org = () => organizations.organizations.find((row) => row.id === PRO_ORG);

  const completed = {
    id: 'evt_checkout', object: 'event', type: 'checkout.session.completed', api_version: '2026-11-18', created: 1, livemode: false, pending_webhooks: 0, request: null,
    data: { object: { id: 'cs_1', object: 'checkout.session', mode: 'subscription', client_reference_id: PRO_ORG, customer: 'cus_1', subscription: 'sub_1', metadata: { organizationId: PRO_ORG, plan: 'pro' } } },
  };
  expect((await post(completed).expect(200)).body).toEqual({ received: true, outcome: 'applied' });
  expect(org()).toMatchObject({ plan: 'pro', subscriptionStatus: 'active' });
  expect(billing.accounts.get(PRO_ORG)).toEqual({ customerId: 'cus_1', subscriptionId: 'sub_1' });
  expect((await post(completed).expect(200)).body.outcome).toBe('duplicate');

  await post(subscriptionEvent('evt_upgrade', 'customer.subscription.updated', 'active', PRICES.enterprise)).expect(200);
  expect(org()).toMatchObject({ plan: 'enterprise', subscriptionStatus: 'active' });

  const failed = {
    id: 'evt_failed', object: 'event', type: 'invoice.payment_failed', api_version: '2026-11-18', created: 1, livemode: false, pending_webhooks: 0, request: null,
    data: { object: { id: 'in_1', object: 'invoice', customer: 'cus_1' } },
  };
  await post(failed).expect(200);
  expect(org()?.subscriptionStatus).toBe('past_due');
  await http.get('/v1/orgs/basque-lab/analytics/summary').query({ from: '2026-01-01', to: '2026-02-01' }).set('Cookie', admin).expect(200);

  await post(subscriptionEvent('evt_deleted', 'customer.subscription.deleted', 'canceled')).expect(200);
  expect(org()?.subscriptionStatus).toBe('canceled');
  expect(billing.accounts.get(PRO_ORG)?.subscriptionId).toBeNull();
  const paused = await http.get('/v1/orgs/basque-lab/analytics/summary').query({ from: '2026-01-01', to: '2026-02-01' }).set('Cookie', admin).expect(402);
  expect(paused.body.code).toBe('SUBSCRIPTION_INACTIVE');
  expect((await http.get('/v1/orgs/basque-lab/billing').set('Cookie', admin).expect(200)).body.billing).toMatchObject({ dataAccess: false, hasBillingAccount: true });

  const unknown = { ...failed, id: 'evt_unknown', data: { object: { id: 'in_2', object: 'invoice', customer: 'cus_nobody' } } };
  expect((await post(unknown).expect(200)).body.outcome).toBe('ignored');
  expect((await post({ ...failed, id: 'evt_other', type: 'customer.created' }).expect(200)).body.outcome).toBe('ignored');
});

it('never changes an ngo_free organization from a payment event', async () => {
  const { http, organizations } = await fixture({ billingGateway: stripeGateway() });
  const event = subscriptionEvent('evt_ngo', 'customer.subscription.deleted', 'canceled');
  event.data.object.metadata.organizationId = NGO_ORG;
  const { body, signature } = signed(event);
  await http.post('/v1/webhooks/stripe').set('Content-Type', 'application/json').set('Stripe-Signature', signature).send(body).expect(200);
  expect(organizations.organizations.find((row) => row.id === NGO_ORG)).toMatchObject({ plan: 'ngo_free', subscriptionStatus: 'none' });
});
