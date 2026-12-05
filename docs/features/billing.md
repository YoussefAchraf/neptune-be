---
feature: billing
title: Organization billing
status: released
since: 0.5.0
task: 012
summary: Organization admins subscribe to the pro or enterprise plan through Stripe Checkout, manage it in the Stripe portal; webhooks mirror plan and status; a fake gateway makes the flow clickable without keys.
endpoints: GET /v1/orgs/{orgSlug}/billing, POST /v1/orgs/{orgSlug}/billing/checkout-session, POST /v1/orgs/{orgSlug}/billing/portal-session, POST /v1/webhooks/stripe
---

# Organization billing

## Overview

Neptune is a SaaS for organizations (ADR 0006, Q-006): `ngo_free` (Surfrider, granted by a super admin, never
billed, every region), `pro` (1 region, 5 seats) and `enterprise` (10 regions, 25 seats). Prices live in
Stripe only (owner); the code maps plans to price ids from the environment.

- Members read `GET /orgs/{orgSlug}/billing`: plan, status, seats used / limit, region limit, whether the data is
  available, whether a billing account exists, the offers and the provider mode (`stripe` or `fake`).
- Admins start a hosted Checkout (`checkout-session`, plan `pro|enterprise`) and are redirected to Stripe; the
  success / cancel URLs return to `/org/{slug}/billing?checkout=success|canceled`. A second subscription is
  refused (409): plan changes and cancelation happen in the Stripe customer portal (`portal-session`).
- `POST /webhooks/stripe` (raw body, `Stripe-Signature`, CSRF-exempt) mirrors the subscription on the
  organization: `checkout.session.completed` -> customer, subscription, plan, `active`;
  `customer.subscription.created|updated` -> status (Stripe `unpaid`/`paused` -> `past_due`, `incomplete` ->
  `none`, `incomplete_expired` -> `canceled`) and plan from the price; `deleted` -> `canceled`;
  `invoice.payment_failed` -> `past_due`. Each event id is stored in `stripe_events` in the same transaction as
  the change, so a replay is skipped. Unknown customers are recorded and logged, never retried.
- Data access: a paid plan keeps analytics and exports while `none`, `trialing`, `active` or `past_due`
  (grace); once `canceled`, those routes answer 402 `SUBSCRIPTION_INACTIVE` until it subscribes again.
  ngo_free is never changed by a payment event.
- Without `STRIPE_SECRET_KEY`, `FakeBillingGateway` completes the checkout at once (the same event path as a
  webhook) and returns to the success URL; the portal returns to the billing page; every webhook is refused.

## Code map

| Part | Files |
|---|---|
| Ports | `src/domain/interfaces/IBillingGateway.ts`, `IBillingRepository.ts` |
| Adapters | `src/infrastructure/services/StripeBillingGateway.ts` (stripe 23.2.0, API 2026-11-18), `FakeBillingGateway.ts`, `src/infrastructure/repositories/PgBillingRepository.ts` |
| Use cases | `src/use-cases/billing/` (GetBilling, StartCheckout, StartPortal, ApplyBillingEvent); `analyticsScope.ts` (`subscriptionAllowsData`) |
| HTTP | `billingRoutes.ts`, `BillingController.ts`, `billingSchemas.ts`; raw body mount in `src/app.ts`; CSRF exemption |
| Data | `stripe_events` (migration `20261204174551_stripe_events`); organization billing columns from task 010 |

## Local acceptance

- Fake gateway: sign in as an organization admin, open Billing, choose a plan: the organization is active at
  once. e2e `tests/e2e/billing.routes.test.ts` covers the flow.
- Real Stripe (UNVERIFIED until the owner provides test keys and prices): set the four `STRIPE_*` variables,
  run `stripe listen --forward-to http://127.0.0.1:4000/v1/webhooks/stripe`, pay with a test card and watch the
  status become `active`.
- Release gate (Q-002): switch Open-Meteo to the paid plan before the first live subscription.

## Testing

e2e `tests/e2e/billing.routes.test.ts`: member / admin / outsider rules, ngo_free refused, fake checkout and
portal, webhook signatures made with the SDK's `generateTestHeaderString` (bad or missing signature 422, replay
skipped, status transitions, 402 once canceled, unknown customer, ngo_free untouched). Integration
`tests/integration/PgBillingRepository.test.ts` (transactional idempotency, lookup by customer).
