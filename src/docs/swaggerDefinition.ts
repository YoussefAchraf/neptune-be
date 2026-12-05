/**
 * LAYER    docs
 * ROLE     The whole OpenAPI document: shared components (error envelope) + every <feature>Docs fragment.
 * USED BY  scripts/exportSwagger.ts (writes docs/openapi.json).
 * RULES    Add one spread per feature. Keep it deterministic (plain objects, no dates) so the CI drift
 *          check only fails on real changes.
 */
import { accountParameters, accountPaths, accountResponses, accountSchemas } from './accountDocs';
import { analyticsPaths, analyticsSchemas } from './analyticsDocs';
import { assistantPaths, assistantSchemas } from './assistantDocs';
import { authPaths, authSchemas, authSecuritySchemes } from './authDocs';
import { billingPaths, billingSchemas } from './billingDocs';
import { healthPaths, healthSchemas, healthSecuritySchemes } from './healthDocs';
import { logbookPaths, logbookSchemas } from './logbookDocs';
import { moderationPaths, moderationSchemas } from './moderationDocs';
import { organizationPaths, organizationSchemas } from './organizationDocs';
import { photoPaths, photoSchemas } from './photoDocs';
import { spotSignalPaths, spotSignalSchemas } from './spotSignalDocs';
import { terminalPaths } from './terminalDocs';

const ERROR_CODE_VALUES = [
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'INVALID_CREDENTIALS',
  'FORBIDDEN',
  'CSRF_INVALID',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'TOKEN_INVALID',
  'EMAIL_NOT_VERIFIED',
  'CONSENT_REQUIRED',
  'SEAT_LIMIT_REACHED',
  'SUBSCRIPTION_INACTIVE',
  'ACCOUNT_DELETED',
  'PAYLOAD_TOO_LARGE',
  'PHOTO_STORAGE_FULL',
  'FORECAST_UNAVAILABLE',
  'ASSISTANT_UNAVAILABLE',
  'INTERNAL_ERROR',
];

export const swaggerSpec = {
  openapi: '3.0.3',
  info: { title: 'Neptune API', version: '1.0.0' },
  servers: [{ url: '/v1', description: 'Versioned API base path (same convention as contracts/openapi)' }],
  paths: {
    ...authPaths,
    ...accountPaths,
    ...assistantPaths,
    ...healthPaths,
    ...organizationPaths,
    ...analyticsPaths,
    ...billingPaths,
    ...moderationPaths,
    ...photoPaths,
    ...logbookPaths,
    ...spotSignalPaths,
    ...terminalPaths,
  },
  components: {
    schemas: {
      ErrorResponse: {
        type: 'object',
        required: ['error', 'code'],
        properties: {
          error: { type: 'string' },
          code: { type: 'string', enum: ERROR_CODE_VALUES },
          details: { type: 'object' },
        },
      },
      ...authSchemas,
      ...accountSchemas,
      ...assistantSchemas,
      ...healthSchemas,
      ...organizationSchemas,
      ...analyticsSchemas,
      ...billingSchemas,
      ...moderationSchemas,
      ...photoSchemas,
      ...logbookSchemas,
      ...spotSignalSchemas,
    },
    securitySchemes: {
      ...authSecuritySchemes,
      ...healthSecuritySchemes,
    },
    parameters: accountParameters,
    responses: {
      ...accountResponses,
      RateLimited: {
        description: 'Too many requests (code RATE_LIMITED, Retry-After header in seconds)',
        headers: { 'Retry-After': { schema: { type: 'integer' } } },
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
      },
      ValidationFailed: {
        description: 'Request does not match the schema (code VALIDATION_FAILED, details.fields)',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
      },
    },
  },
} as const;
