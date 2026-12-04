/**
 * LAYER    docs
 * ROLE     OpenAPI fragment of spot submissions and moderation (task 014, contracts/openapi/moderation.yaml 1.0.0).
 *          Merged by swaggerDefinition.ts.
 * RULES    Must describe exactly what moderationRoutes + ModerationController + the use cases return.
 */
const json = (ref: string): Record<string, { schema: { $ref: string } }> => ({ 'application/json': { schema: { $ref: `#/components/schemas/${ref}` } } });
const errorContent = json('ErrorResponse');
const err = (description: string): { description: string; content: typeof errorContent } => ({ description, content: errorContent });
const id = { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
const userId = { name: 'userId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
const limit = { name: 'limit', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 50, default: 20 } };
const cursor = { name: 'cursor', in: 'query', required: false, schema: { type: 'string' }, description: 'nextCursor of the previous page' };
const rateLimited = { $ref: '#/components/responses/RateLimited' };
const signedIn = { '401': err('Not signed in (UNAUTHENTICATED)'), '429': rateLimited };
const moderator = { ...signedIn, '403': err('Not a moderator or super admin (FORBIDDEN), or CSRF_INVALID on writes') };
const superAdmin = { ...signedIn, '403': err('Not a super admin (FORBIDDEN), or CSRF_INVALID on writes') };
const invalid = { '422': err('Invalid input (VALIDATION_FAILED)') };

const decision = (operationId: string, summary: string, envelope: string, what: string): Record<string, unknown> => ({
  post: {
    operationId, tags: ['moderation'], summary,
    description: `Only a ${what} of the caller's regions (404 outside them, like an unknown id); 409 when it is not waiting for a review any more. Audit-logged with the moderator id.`,
    parameters: [id],
    responses: { '200': { description: 'Updated', content: json(envelope) }, '404': err('Unknown, or outside the caller\'s regions (NOT_FOUND)'), '409': err('Already reviewed (CONFLICT)'), ...moderator, ...invalid },
  },
});

export const moderationPaths = {
  '/spots/submissions': {
    get: {
      operationId: 'listMySpotSubmissions', tags: ['moderation'], summary: 'The spots I suggested and their review status',
      description: 'Newest first, at most 50.',
      responses: { '200': { description: 'My submissions', content: json('ReviewSpotList') }, ...signedIn },
    },
  },
  '/spots': {
    post: {
      operationId: 'submitSpot', tags: ['moderation'], summary: 'Suggest a new spot (pending until a moderator approves it)',
      description: 'Any signed-in user, 10 per hour. The spot is not on the public map until a moderator of its region approves it. Coordinates are kept to 5 decimals; the timezone must be an IANA zone.',
      requestBody: { required: true, content: json('SpotSubmission') },
      responses: {
        '201': { description: 'Submitted (pending)', content: json('ReviewSpotEnvelope') },
        '403': err('CSRF_INVALID'),
        '409': err('A spot with this name already exists in this city (CONFLICT)'),
        ...signedIn, ...invalid,
      },
    },
  },
  '/moderation/scope': {
    get: {
      operationId: 'getModerationScope', tags: ['moderation'], summary: 'The regions the caller moderates',
      responses: { '200': { description: 'Scope', content: json('ModerationScope') }, ...moderator },
    },
  },
  '/moderation/spots': {
    get: {
      operationId: 'listModerationSpots', tags: ['moderation'], summary: 'Spot queue of the caller\'s regions (oldest first)',
      parameters: [{ name: 'status', in: 'query', required: false, schema: { type: 'string', enum: ['pending', 'verified', 'rejected'], default: 'pending' } }, limit, cursor],
      responses: { '200': { description: 'Page', content: json('ReviewSpotPage') }, ...moderator, ...invalid },
    },
  },
  '/moderation/spots/{id}/approve': decision('approveSpot', 'Approve a pending spot (it appears on the map)', 'ReviewSpotEnvelope', 'pending spot'),
  '/moderation/spots/{id}/reject': decision('rejectSpot', 'Reject a pending spot', 'ReviewSpotEnvelope', 'pending spot'),
  '/moderation/surf-sessions': {
    get: {
      operationId: 'listModerationSurfSessions', tags: ['moderation'], summary: 'Flagged pollution reports of the caller\'s regions (oldest first)',
      description: 'Reports with moderate/high pollution or chemical/bacteriological types are flagged (Q-011). No user identity is returned.',
      parameters: [{ name: 'reviewStatus', in: 'query', required: false, schema: { type: 'string', enum: ['unreviewed', 'validated', 'rejected'], default: 'unreviewed' } }, limit, cursor],
      responses: { '200': { description: 'Page', content: json('ReviewSessionPage') }, ...moderator, ...invalid },
    },
  },
  '/moderation/surf-sessions/{id}/validate': decision('validateSurfSession', 'Validate a flagged pollution report', 'ReviewSessionEnvelope', 'flagged report'),
  '/moderation/surf-sessions/{id}/reject': decision('rejectSurfSession', 'Reject a flagged pollution report', 'ReviewSessionEnvelope', 'flagged report'),
  '/admin/moderators': {
    get: {
      operationId: 'listModerators', tags: ['moderation'], summary: 'Every moderator and their regions (super admin)',
      responses: { '200': { description: 'Moderators', content: json('ModeratorList') }, ...superAdmin },
    },
    post: {
      operationId: 'createModerator', tags: ['moderation'], summary: 'Make a user a moderator of regions, by email (super admin)',
      description: 'The new role reaches the user\'s access token at the next refresh (at most 15 minutes).',
      requestBody: { required: true, content: json('CreateModeratorRequest') },
      responses: { '200': { description: 'Moderator', content: json('ModeratorEnvelope') }, '404': err('No user with this email (NOT_FOUND)'), '409': err('The user is a super admin (CONFLICT)'), ...superAdmin, ...invalid },
    },
  },
  '/admin/moderators/{userId}/regions': {
    put: {
      operationId: 'setModeratorRegions', tags: ['moderation'], summary: 'Replace a moderator\'s regions (super admin)',
      description: 'An empty list turns the user back into a waterman.',
      parameters: [userId],
      requestBody: { required: true, content: json('ModeratorRegions') },
      responses: { '200': { description: 'Moderator', content: json('ModeratorEnvelope') }, '404': err('Unknown user (NOT_FOUND)'), '409': err('The user is a super admin (CONFLICT)'), ...superAdmin, ...invalid },
    },
  },
};

const object = (properties: Record<string, unknown>, optional: string[] = []): Record<string, unknown> => ({
  type: 'object', additionalProperties: false, required: Object.keys(properties).filter((key) => !optional.includes(key)), properties,
});
const ref = (name: string): { $ref: string } => ({ $ref: `#/components/schemas/${name}` });
const uuid = { type: 'string', format: 'uuid' };
const time = { type: 'string', format: 'date-time' };
const country = { type: 'string', pattern: '^[A-Za-z]{2}$' };
const region = object({ countryCode: country, adminAreaCode: { type: 'string', maxLength: 10, description: '`*` = the whole country' } });
const seabed = { type: 'string', enum: ['sand', 'rock', 'reef', 'mixed', 'unknown'] };
const breakType = { type: 'string', enum: ['beach', 'reef', 'point', 'rivermouth', 'other'] };
const nextCursor = { type: 'string', nullable: true };

export const moderationSchemas = {
  SpotSubmission: object({
    name: { type: 'string', minLength: 1, maxLength: 100 },
    city: { type: 'string', minLength: 1, maxLength: 100 },
    countryCode: country,
    adminAreaCode: { type: 'string', minLength: 1, maxLength: 10, description: 'First-level admin area (FR departement, ES provincia...)' },
    lat: { type: 'number', minimum: -90, maximum: 90 },
    lng: { type: 'number', minimum: -180, maximum: 180 },
    timezone: { type: 'string', example: 'Europe/Paris' },
    seabed,
    breakType,
  }),
  ReviewSpot: object({
    id: uuid, name: { type: 'string' }, city: { type: 'string' }, countryCode: { type: 'string' }, adminAreaCode: { type: 'string' },
    lat: { type: 'number' }, lng: { type: 'number' }, timezone: { type: 'string' }, seabed, breakType,
    status: { type: 'string', enum: ['pending', 'verified', 'rejected'] }, createdAt: time,
  }),
  ReviewSpotEnvelope: object({ spot: ref('ReviewSpot') }),
  ReviewSpotList: object({ items: { type: 'array', items: ref('ReviewSpot') } }),
  ReviewSpotPage: object({ items: { type: 'array', items: ref('ReviewSpot') }, nextCursor }),
  ReviewSession: object({
    id: uuid, startedAt: time, endedAt: time, createdAt: time,
    pollutionLevel: { type: 'string', enum: ['none', 'low', 'moderate', 'high'] },
    pollutionTypes: { type: 'array', items: { type: 'string', enum: ['debris', 'chemical', 'bacteriological'] } },
    notes: { type: 'string', nullable: true },
    reviewStatus: { type: 'string', enum: ['not_flagged', 'unreviewed', 'validated', 'rejected'] },
    spot: object({ id: uuid, name: { type: 'string' }, city: { type: 'string' }, countryCode: { type: 'string' }, adminAreaCode: { type: 'string' } }),
    photos: { type: 'array', description: 'Pollution photos (task 015), viewable by moderators of the region', items: object({ id: uuid, url: { type: 'string' } }) },
  }),
  ReviewSessionEnvelope: object({ surfSession: ref('ReviewSession') }),
  ReviewSessionPage: object({ items: { type: 'array', items: ref('ReviewSession') }, nextCursor }),
  ModerationScope: object({ allRegions: { type: 'boolean' }, regions: { type: 'array', items: region } }),
  Moderator: object({ userId: uuid, email: { type: 'string', format: 'email' }, displayName: { type: 'string' }, regions: { type: 'array', items: region } }),
  ModeratorEnvelope: object({ moderator: ref('Moderator') }),
  ModeratorList: object({ items: { type: 'array', items: ref('Moderator') } }),
  ModeratorRegions: object({ regions: { type: 'array', maxItems: 50, items: region } }),
  CreateModeratorRequest: object({ email: { type: 'string', format: 'email' }, regions: { type: 'array', minItems: 1, maxItems: 50, items: region } }),
};
