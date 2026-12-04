/**
 * LAYER    docs
 * ROLE     OpenAPI fragment of the auth feature, copied from contracts/openapi/auth.yaml 2.0.0 (paths,
 *          LoginRequest, User, OrganizationMembership, UserEnvelope). Merged by swaggerDefinition.ts.
 * RULES    Must describe exactly what authRoutes + CurrentUserPresenter return.
 */
const errorContent = { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } };
const userEnvelopeContent = { 'application/json': { schema: { $ref: '#/components/schemas/UserEnvelope' } } };
const csrfHeader = {
  name: 'X-CSRF-Token',
  in: 'header',
  required: true,
  description: 'Value of the csrfToken cookie (double submit)',
  schema: { type: 'string' },
};

export const authPaths = {
  '/auth/login': {
    post: {
      operationId: 'login',
      summary: 'Sign in with email and password',
      description:
        'Exempt from CSRF. Rate limited per IP (10 failed attempts per 15 min). Unknown email and wrong password return the same 401. 403 only after a correct password: FORBIDDEN (disabled), ACCOUNT_DELETED (deletion requested, task 013) or EMAIL_NOT_VERIFIED.',
      tags: ['auth'],
      security: [],
      requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } } } },
      responses: {
        '200': { description: 'Signed in. Sets accessToken, refreshToken (httpOnly) and csrfToken (readable) cookies.', content: userEnvelopeContent },
        '400': { description: 'Malformed JSON (code VALIDATION_FAILED, no details)', content: errorContent },
        '401': { description: 'Email or password incorrect (code INVALID_CREDENTIALS)', content: errorContent },
        '403': { description: 'Account disabled (FORBIDDEN) or email not verified (EMAIL_NOT_VERIFIED)', content: errorContent },
        '422': { $ref: '#/components/responses/ValidationFailed' },
        '429': { $ref: '#/components/responses/RateLimited' },
      },
    },
  },
  '/auth/refresh': {
    post: {
      operationId: 'refreshSession',
      summary: 'Rotate the refresh token and issue a new access token',
      description: 'Requires the refreshToken cookie and X-CSRF-Token. Reuse of a rotated refresh token revokes the whole session (401).',
      tags: ['auth'],
      security: [{ refreshCookie: [] }],
      parameters: [csrfHeader],
      responses: {
        '204': { description: 'Session refreshed. New accessToken, refreshToken and csrfToken cookies set.' },
        '401': { description: 'Missing, expired or invalid session (code UNAUTHENTICATED)', content: errorContent },
        '403': { description: 'Missing or mismatching CSRF token (code CSRF_INVALID)', content: errorContent },
        '429': { $ref: '#/components/responses/RateLimited' },
      },
    },
  },
  '/auth/logout': {
    post: {
      operationId: 'logout',
      summary: 'Revoke the current session and clear auth cookies',
      description: 'Idempotent - succeeds even with a missing or expired session.',
      tags: ['auth'],
      security: [],
      parameters: [csrfHeader],
      responses: {
        '204': { description: 'Signed out. Auth cookies cleared.' },
        '403': { description: 'Missing or mismatching CSRF token (code CSRF_INVALID)', content: errorContent },
        '429': { $ref: '#/components/responses/RateLimited' },
      },
    },
  },
  '/auth/whoami': {
    get: {
      operationId: 'whoami',
      summary: 'Return the authenticated user (session bootstrap)',
      tags: ['auth'],
      security: [{ accessCookie: [] }],
      responses: {
        '200': { description: 'Current user', content: userEnvelopeContent },
        '401': { description: 'Missing, expired or invalid session (code UNAUTHENTICATED)', content: errorContent },
        '429': { $ref: '#/components/responses/RateLimited' },
      },
    },
  },
} as const;

export const authSecuritySchemes = {
  accessCookie: { type: 'apiKey', in: 'cookie', name: 'accessToken' },
  refreshCookie: { type: 'apiKey', in: 'cookie', name: 'refreshToken' },
} as const;

export const authSchemas = {
  LoginRequest: {
    type: 'object',
    additionalProperties: false,
    required: ['email', 'password'],
    properties: {
      email: { type: 'string', format: 'email', maxLength: 254 },
      password: { type: 'string', minLength: 8, maxLength: 128 },
    },
  },
  User: {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'email', 'displayName', 'platformRole', 'status', 'emailVerified', 'healthConsent', 'preferredSport', 'homeRegion', 'organization', 'createdAt'],
    properties: {
      id: { type: 'string', format: 'uuid' },
      email: { type: 'string', format: 'email' },
      displayName: { type: 'string', minLength: 1, maxLength: 50 },
      platformRole: { type: 'string', enum: ['waterman', 'moderator', 'super_admin'] },
      status: { type: 'string', enum: ['active', 'disabled'] },
      emailVerified: { type: 'boolean' },
      healthConsent: { type: 'boolean' },
      preferredSport: { type: 'string', nullable: true, enum: ['surf', 'bodyboard', 'kitesurf', 'windsurf', 'sup', 'swim', 'other'] },
      homeRegion: { type: 'string', nullable: true, maxLength: 100 },
      organization: { $ref: '#/components/schemas/OrganizationMembership' },
      createdAt: { type: 'string', format: 'date-time' },
    },
  },
  OrganizationMembership: {
    type: 'object',
    nullable: true,
    additionalProperties: false,
    required: ['id', 'slug', 'name', 'orgRole'],
    properties: {
      id: { type: 'string', format: 'uuid' },
      slug: { type: 'string' },
      name: { type: 'string' },
      orgRole: { type: 'string', enum: ['analyst', 'admin'] },
    },
  },
  UserEnvelope: {
    type: 'object',
    additionalProperties: false,
    required: ['user'],
    properties: { user: { $ref: '#/components/schemas/User' } },
  },
} as const;
