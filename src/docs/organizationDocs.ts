/**
 * LAYER    docs
 * ROLE     OpenAPI fragment of the organizations (task 010, contracts/openapi/organizations.yaml 1.0.0). Merged by
 *          swaggerDefinition.ts.
 * RULES    Must describe exactly what organizationRoutes + OrganizationController + OrganizationPresenter return.
 */
const json = (ref: string): Record<string, { schema: { $ref: string } }> => ({ 'application/json': { schema: { $ref: `#/components/schemas/${ref}` } } });
const errorContent = json('ErrorResponse');
const err = (description: string): { description: string; content: typeof errorContent } => ({ description, content: errorContent });
const signedIn = { '401': err('Not signed in (code UNAUTHENTICATED)'), '429': { $ref: '#/components/responses/RateLimited' } };
const invalid = { '422': { $ref: '#/components/responses/ValidationFailed' } };
const hidden = { '404': err('Unknown organization, or the caller is not a member (same answer, code NOT_FOUND)') };
const write403 = { '403': err('CSRF_INVALID, or FORBIDDEN (organization admins only)') };
const slugParam = { name: 'orgSlug', in: 'path', required: true, schema: { type: 'string', pattern: '^[a-z0-9]+(-[a-z0-9]+)*$' } };
const uuidParam = (name: string): Record<string, unknown> => ({ name, in: 'path', required: true, schema: { type: 'string', format: 'uuid' } });

export const organizationPaths = {
  '/admin/organizations': {
    post: {
      operationId: 'createOrganization', tags: ['organizations'], summary: 'Create an organization (super admin)',
      description: 'Region limits per plan: pro 1, enterprise 10, ngo_free unlimited (sees every region). The first admin joins by invite.',
      requestBody: { required: true, content: json('CreateOrganizationRequest') },
      responses: { '201': { description: 'Created', content: json('OrganizationEnvelope') }, '403': err('CSRF_INVALID or not a super admin (FORBIDDEN)'),
        '409': err('Slug already used (CONFLICT)'), ...invalid, ...signedIn },
    },
    get: {
      operationId: 'listOrganizations', tags: ['organizations'], summary: 'Every organization with regions and seats (super admin)',
      responses: { '200': { description: 'Organizations, newest first (max 200)', content: json('OrganizationList') }, '403': err('Not a super admin (FORBIDDEN)'), ...signedIn },
    },
  },
  '/admin/organizations/{slug}/regions': {
    put: {
      operationId: 'setOrganizationRegions', tags: ['organizations'], summary: 'Replace the regions of an organization (super admin)',
      parameters: [{ ...slugParam, name: 'slug' }],
      requestBody: { required: true, content: json('RegionsRequest') },
      responses: { '200': { description: 'Saved (upper-cased, deduplicated)', content: json('RegionsEnvelope') }, '403': err('CSRF_INVALID or not a super admin (FORBIDDEN)'),
        '404': err('Unknown organization (NOT_FOUND)'), ...invalid, ...signedIn },
    },
  },
  '/orgs/{orgSlug}': {
    get: {
      operationId: 'getOrganization', tags: ['organizations'], summary: 'The organization shell: plan, status, regions, seats, my role',
      description: 'Members and super admins (audited; myRole null).',
      parameters: [slugParam],
      responses: { '200': { description: 'Organization', content: json('OrganizationDetailsEnvelope') }, ...hidden, ...signedIn },
    },
  },
  '/orgs/{orgSlug}/members': {
    get: {
      operationId: 'listOrganizationMembers', tags: ['organizations'], summary: 'Members (any member) and pending invites (admins only, else empty)',
      parameters: [slugParam],
      responses: { '200': { description: 'Members and invites', content: json('MembersResponse') }, ...hidden, ...signedIn },
    },
  },
  '/orgs/{orgSlug}/members/{userId}': {
    patch: {
      operationId: 'changeOrganizationMemberRole', tags: ['organizations'], summary: 'Change a member role (admins)',
      parameters: [slugParam, uuidParam('userId')],
      requestBody: { required: true, content: json('MemberRoleRequest') },
      responses: { '200': { description: 'Updated', content: json('MemberEnvelope') }, ...write403, '404': err('Unknown organization, non-member caller or unknown member (NOT_FOUND)'),
        '409': err('Would leave the organization without an admin (CONFLICT)'), ...invalid, ...signedIn },
    },
    delete: {
      operationId: 'removeOrganizationMember', tags: ['organizations'], summary: 'Remove a member (admins) or leave (self)',
      parameters: [slugParam, uuidParam('userId')],
      responses: { '204': { description: 'Removed' }, ...write403, '404': err('Unknown organization, non-member caller or unknown member (NOT_FOUND)'),
        '409': err('Would leave the organization without an admin (CONFLICT)'), ...signedIn },
    },
  },
  '/orgs/{orgSlug}/invites': {
    post: {
      operationId: 'inviteOrganizationMember', tags: ['organizations'], summary: 'Invite an email address (admins); emails a link /org-invite#token=',
      description: 'Seats = members + pending invites. Inviting the same address again replaces its pending invite (new link).',
      parameters: [slugParam],
      requestBody: { required: true, content: json('InviteRequest') },
      responses: { '201': { description: 'Invite sent', content: json('InviteEnvelope') }, ...write403, ...hidden,
        '409': err('Already a member (CONFLICT) or no seat left for the plan (SEAT_LIMIT_REACHED)'), ...invalid, ...signedIn },
    },
  },
  '/orgs/{orgSlug}/invites/{inviteId}': {
    delete: {
      operationId: 'revokeOrganizationInvite', tags: ['organizations'], summary: 'Revoke a pending invite (admins)',
      parameters: [slugParam, uuidParam('inviteId')],
      responses: { '204': { description: 'Revoked' }, ...write403, '404': err('Unknown organization, non-member caller or no such pending invite (NOT_FOUND)'), ...signedIn },
    },
  },
  '/org-invites/accept': {
    post: {
      operationId: 'acceptOrganizationInvite', tags: ['organizations'], summary: 'Join the organization of an invite (signed-in invitee)',
      requestBody: { required: true, content: json('AcceptInviteRequest') },
      responses: {
        '200': { description: 'Joined; the user now carries the organization', content: json('UserEnvelope') },
        '400': err('Unknown, used or expired link (TOKEN_INVALID)'),
        '403': err('CSRF_INVALID, or the invite was sent to another email address (FORBIDDEN)'),
        '409': err('Already in an organization (CONFLICT)'), ...invalid, ...signedIn,
      },
    },
  },
};

const iso = { type: 'string', format: 'date-time' };
const orgRole = { type: 'string', enum: ['analyst', 'admin'] };
const plan = { type: 'string', enum: ['ngo_free', 'pro', 'enterprise'] };
const ref = (name: string): { $ref: string } => ({ $ref: `#/components/schemas/${name}` });
const object = (properties: Record<string, unknown>, required = Object.keys(properties)): Record<string, unknown> => ({ type: 'object', additionalProperties: false, required, properties });

export const organizationSchemas = {
  OrganizationRegion: object({
    countryCode: { type: 'string', pattern: '^[A-Za-z]{2}$' },
    adminAreaCode: { type: 'string', maxLength: 10, description: 'First-level admin area code, or * for the whole country' },
  }),
  Organization: object({
    id: { type: 'string', format: 'uuid' },
    name: { type: 'string', minLength: 1, maxLength: 120 },
    slug: { type: 'string' },
    plan,
    subscriptionStatus: { type: 'string', enum: ['none', 'trialing', 'active', 'past_due', 'canceled'] },
    createdAt: iso,
  }),
  Seats: object({ used: { type: 'integer', minimum: 0 }, limit: { type: 'integer', minimum: 1 } }),
  OrganizationSummary: { allOf: [ref('Organization'), object({ regions: { type: 'array', items: ref('OrganizationRegion') }, seats: ref('Seats') })] },
  OrganizationDetails: {
    allOf: [ref('Organization'), object({
      regions: { type: 'array', items: ref('OrganizationRegion') },
      seats: ref('Seats'),
      myRole: { ...orgRole, nullable: true },
      canManage: { type: 'boolean' },
    })],
  },
  OrganizationEnvelope: object({ organization: ref('Organization') }),
  OrganizationDetailsEnvelope: object({ organization: ref('OrganizationDetails') }),
  OrganizationList: object({ items: { type: 'array', items: ref('OrganizationSummary') } }),
  CreateOrganizationRequest: object({
    name: { type: 'string', minLength: 1, maxLength: 120 },
    slug: { type: 'string', minLength: 3, maxLength: 50, pattern: '^[a-z0-9]+(-[a-z0-9]+)*$' },
    plan,
    regions: { type: 'array', maxItems: 50, items: ref('OrganizationRegion') },
  }, ['name', 'slug', 'plan']),
  RegionsRequest: object({ regions: { type: 'array', maxItems: 50, items: ref('OrganizationRegion') } }),
  RegionsEnvelope: object({ regions: { type: 'array', items: ref('OrganizationRegion') } }),
  OrganizationMember: object({ userId: { type: 'string', format: 'uuid' }, displayName: { type: 'string' }, email: { type: 'string', format: 'email' }, orgRole, createdAt: iso }),
  OrganizationInvite: object({ id: { type: 'string', format: 'uuid' }, email: { type: 'string', format: 'email' }, orgRole, expiresAt: iso, createdAt: iso }),
  MembersResponse: object({ members: { type: 'array', items: ref('OrganizationMember') }, invites: { type: 'array', items: ref('OrganizationInvite') } }),
  MemberRoleRequest: object({ orgRole }),
  MemberEnvelope: object({ member: ref('OrganizationMember') }),
  InviteRequest: object({ email: { type: 'string', format: 'email', maxLength: 254 }, orgRole, locale: { type: 'string', enum: ['fr', 'en'] } }),
  InviteEnvelope: object({ invite: ref('OrganizationInvite') }),
  AcceptInviteRequest: object({ token: { type: 'string', minLength: 43, maxLength: 43 } }),
};
