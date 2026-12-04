/**
 * LAYER    docs
 * ROLE     OpenAPI fragment of the health check-ins and daily jobs (task 009), copied from
 *          contracts/openapi/health.yaml 1.0.0 and account.yaml (health-consent). Merged by swaggerDefinition.ts.
 * RULES    Must describe exactly what healthCheckInRoutes + HealthCheckInController return.
 */
const json = (ref: string): Record<string, { schema: { $ref: string } }> => ({ 'application/json': { schema: { $ref: `#/components/schemas/${ref}` } } });
const errorContent = json('ErrorResponse');
const hiddenWhenOff = { description: 'Health features switched off (HEALTH_FEATURES_ENABLED=false) or unknown session (code NOT_FOUND)', content: errorContent };
const signedIn = { '401': { description: 'Not signed in (code UNAUTHENTICATED)', content: errorContent }, '429': { $ref: '#/components/responses/RateLimited' } };
const csrf = { '403': { description: 'Missing or invalid CSRF header (CSRF_INVALID) or no health consent (CONSENT_REQUIRED)', content: errorContent } };

export const healthPaths = {
  '/features': {
    get: {
      operationId: 'getFeatureFlags', tags: ['health'], security: [], summary: 'Public feature flags',
      responses: { '200': { description: 'Flags', content: json('FeatureFlags') }, '429': { $ref: '#/components/responses/RateLimited' } },
    },
  },
  '/account/health-consent': {
    put: {
      operationId: 'grantHealthConsent', tags: ['health'], summary: 'Opt in to health check-ins (GDPR Art. 9 explicit consent)',
      description: 'Idempotent. consentVersion must equal GET /features healthConsentVersion (else 422).',
      requestBody: { required: true, content: json('HealthConsentRequest') },
      responses: { '200': { description: 'Consent recorded', content: json('UserEnvelope') }, ...csrf, '404': hiddenWhenOff, '422': { $ref: '#/components/responses/ValidationFailed' }, ...signedIn },
    },
    delete: {
      operationId: 'withdrawHealthConsent', tags: ['health'], summary: 'Withdraw the health consent and delete every past check-in',
      responses: { '204': { description: 'Withdrawn (idempotent)' }, ...csrf, '404': hiddenWhenOff, ...signedIn },
    },
  },
  '/health-follow-ups/pending': {
    get: {
      operationId: 'listPendingFollowUps', tags: ['health'], summary: 'My sessions ended 12 h - 7 days ago without a check-in',
      responses: { '200': { description: 'Pending check-ins (empty without consent)', content: json('PendingFollowUps') }, '404': hiddenWhenOff, ...signedIn },
    },
  },
  '/health-follow-ups/{surfSessionId}': {
    put: {
      operationId: 'submitFollowUp', tags: ['health'], summary: 'Report how I felt after one of my sessions (one report per session, replaced on repeat)',
      parameters: [{ name: 'surfSessionId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      requestBody: { required: true, content: json('FollowUpRequest') },
      responses: {
        '200': { description: 'Stored', content: json('FollowUpEnvelope') }, ...csrf, '404': hiddenWhenOff,
        '422': { description: 'Invalid symptoms (none must be alone) or outside the 12 h - 7 days window (code VALIDATION_FAILED)', content: errorContent }, ...signedIn,
      },
    },
  },
  '/internal/jobs/daily': {
    post: {
      operationId: 'runDailyJobs', tags: ['internal'], summary: 'Run the daily jobs (scheduler only)',
      description: 'Authorization: Bearer JOBS_TOKEN (constant-time compare). CSRF-exempt. Idempotent: reminders are sent once per session.',
      security: [{ jobsToken: [] }],
      responses: {
        '200': { description: 'Counts per step', content: json('DailyJobsReport') },
        '401': { description: 'Missing or wrong token, or no token configured (code UNAUTHENTICATED)', content: errorContent },
        '429': { $ref: '#/components/responses/RateLimited' },
      },
    },
  },
};

export const healthSecuritySchemes = { jobsToken: { type: 'http', scheme: 'bearer' } };

const symptoms = { type: 'string', enum: ['otitis', 'gastroenteritis', 'skin_irritation', 'none'] };

export const healthSchemas = {
  HealthConsentRequest: {
    type: 'object', additionalProperties: false, required: ['consentVersion'],
    properties: { consentVersion: { type: 'string', maxLength: 20, description: 'Must equal GET /features healthConsentVersion' } },
  },
  FeatureFlags: {
    type: 'object', required: ['health', 'healthConsentVersion'],
    properties: { health: { type: 'boolean' }, healthConsentVersion: { type: 'string', nullable: true, description: 'null when health is off' } },
  },
  PendingFollowUps: {
    type: 'object', required: ['consented', 'items'],
    properties: {
      consented: { type: 'boolean' },
      items: { type: 'array', maxItems: 10, items: { type: 'object', required: ['surfSessionId', 'spotId', 'spotName', 'startedAt', 'endedAt'], properties: {
        surfSessionId: { type: 'string', format: 'uuid' }, spotId: { type: 'string', format: 'uuid' }, spotName: { type: 'string' },
        startedAt: { type: 'string', format: 'date-time' }, endedAt: { type: 'string', format: 'date-time' } } } },
    },
  },
  FollowUpRequest: {
    type: 'object', additionalProperties: false, required: ['symptoms'],
    properties: { symptoms: { type: 'array', minItems: 1, maxItems: 4, uniqueItems: true, items: symptoms, description: 'none must be alone' } },
  },
  FollowUpEnvelope: {
    type: 'object', required: ['followUp'],
    properties: { followUp: { type: 'object', required: ['surfSessionId', 'symptoms', 'reportedAt'], properties: {
      surfSessionId: { type: 'string', format: 'uuid' }, symptoms: { type: 'array', items: symptoms }, reportedAt: { type: 'string', format: 'date-time' } } } },
  },
  DailyJobsReport: {
    type: 'object', required: ['report'],
    properties: { report: { type: 'object', additionalProperties: { type: 'integer' }, description: 'healthReminders, healthRemindersFailed, expiredRefreshTokens, expiredEmailTokens, then later steps' } },
  },
};
