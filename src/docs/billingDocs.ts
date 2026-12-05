/**
 * LAYER    docs
 * ROLE     OpenAPI fragment of organization billing (task 012, contracts/openapi/billing.yaml 1.0.0). Merged by
 *          swaggerDefinition.ts.
 * RULES    Must describe exactly what billingRoutes + BillingController + the use cases return.
 */
const json = (ref: string): Record<string, { schema: { $ref: string } }> => ({ 'application/json': { schema: { $ref: `#/components/schemas/${ref}` } } });
const errorContent = json('ErrorResponse');
const err = (description: string): { description: string; content: typeof errorContent } => ({ description, content: errorContent });
const slug = { name: 'orgSlug', in: 'path', required: true, schema: { type: 'string' } };
const common = {
  '401': err('Not signed in (UNAUTHENTICATED)'),
  '404': err('Unknown organization, or the caller is not a member (same answer, NOT_FOUND)'),
  '429': { $ref: '#/components/responses/RateLimited' },
};
const writes = {
  ...common,
  '403': err('Not an organization admin (FORBIDDEN), or CSRF_INVALID'),
  '422': err('Invalid body (VALIDATION_FAILED)'),
};

export const billingPaths = {
  '/orgs/{orgSlug}/billing': {
    get: {
      operationId: 'getOrganizationBilling', tags: ['billing'], summary: 'Plan, subscription status, seats, offers and provider mode',
      description: 'Every member reads it; canManage tells whether the caller may start checkout / portal sessions. provider `fake` = no payment (local).',
      parameters: [slug],
      responses: { '200': { description: 'Billing view', content: json('BillingEnvelope') }, ...common },
    },
  },
  '/orgs/{orgSlug}/billing/checkout-session': {
    post: {
      operationId: 'createBillingCheckoutSession', tags: ['billing'], summary: 'Start a hosted checkout for a paid plan (admins)',
      description: 'Returns the URL to redirect the browser to. ngo_free organizations are never billed (409); an organization with a live subscription changes plan in the portal (409). With the fake provider the subscription is active at once.',
      parameters: [slug],
      requestBody: { required: true, content: json('CheckoutRequest') },
      responses: { '200': { description: 'Redirect URL', content: json('RedirectUrl') }, '409': err('ngo_free, or a live subscription exists (CONFLICT)'), ...writes },
    },
  },
  '/orgs/{orgSlug}/billing/portal-session': {
    post: {
      operationId: 'createBillingPortalSession', tags: ['billing'], summary: 'Open the customer portal (admins)',
      description: 'Payment method, invoices, plan change and cancelation; returns to /org/{orgSlug}/billing.',
      parameters: [slug],
      responses: { '200': { description: 'Redirect URL', content: json('RedirectUrl') }, '409': err('No billing account yet (CONFLICT)'), ...writes },
    },
  },
  '/webhooks/stripe': {
    post: {
      operationId: 'receiveStripeWebhook', tags: ['billing'], summary: 'Stripe webhook (signature-verified, idempotent)',
      description: 'Raw body verified with the Stripe-Signature header (CSRF-exempt, no session). Handles checkout.session.completed, customer.subscription.created|updated|deleted and invoice.payment_failed; a replayed event id is skipped. Other types are recorded and ignored.',
      parameters: [{ name: 'Stripe-Signature', in: 'header', required: true, schema: { type: 'string' } }],
      requestBody: { required: true, content: { 'application/json': { schema: { type: 'object' } } } },
      responses: {
        '200': { description: 'Received', content: json('WebhookReceipt') },
        '422': err('Missing or invalid signature, or the fake provider is active (VALIDATION_FAILED)'),
        '429': { $ref: '#/components/responses/RateLimited' },
      },
    },
  },
};

const object = (properties: Record<string, unknown>): Record<string, unknown> => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const int = { type: 'integer', minimum: 0 };
const paidPlan = { type: 'string', enum: ['pro', 'enterprise'] };

export const billingSchemas = {
  BillingEnvelope: object({
    billing: object({
      plan: { type: 'string', enum: ['ngo_free', 'pro', 'enterprise'] },
      subscriptionStatus: { type: 'string', enum: ['none', 'trialing', 'active', 'past_due', 'canceled'] },
      seats: object({ used: int, limit: int }),
      regionLimit: { type: 'integer', nullable: true, description: 'null = every region' },
      dataAccess: { type: 'boolean', description: 'false once a paid subscription is canceled (analytics answer 402)' },
      hasBillingAccount: { type: 'boolean' },
      canManage: { type: 'boolean' },
      provider: { type: 'string', enum: ['stripe', 'fake'] },
      offers: { type: 'array', items: object({ plan: paidPlan, seats: int, regions: { type: 'integer', nullable: true } }) },
    }),
  }),
  CheckoutRequest: object({ plan: paidPlan }),
  RedirectUrl: object({ url: { type: 'string', format: 'uri' } }),
  WebhookReceipt: object({ received: { type: 'boolean', enum: [true] }, outcome: { type: 'string', enum: ['applied', 'duplicate', 'ignored'] } }),
};
