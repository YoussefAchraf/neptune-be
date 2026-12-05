/**
 * LAYER    docs
 * ROLE     OpenAPI fragment of pollution photos (task 015, ADR 0010, contracts/openapi/photos.yaml 1.0.0). Merged by
 *          swaggerDefinition.ts.
 * RULES    Must describe exactly what photoRoutes + PhotoController + the use cases return.
 */
const json = (ref: string): Record<string, { schema: { $ref: string } }> => ({ 'application/json': { schema: { $ref: `#/components/schemas/${ref}` } } });
const errorContent = json('ErrorResponse');
const err = (description: string): { description: string; content: typeof errorContent } => ({ description, content: errorContent });
const uuidParam = (name: string): Record<string, unknown> => ({ name, in: 'path', required: true, schema: { type: 'string', format: 'uuid' } });
const common = { '401': err('Not signed in (UNAUTHENTICATED)'), '429': { $ref: '#/components/responses/RateLimited' } };
const binary = { type: 'string', format: 'binary' };

export const photoPaths = {
  '/surf-sessions/{id}/photos': {
    post: {
      operationId: 'uploadSessionPhoto', tags: ['photos'], summary: 'Add a pollution photo to my surf session (raw image body)',
      description: 'Owner only. The browser sends a compressed image (WebP or JPEG, at most 300 kB, at most 2000 px a side). Magic bytes must match Content-Type; Exif / XMP / IPTC metadata is stripped before storage. At most 3 photos per session; the session enters the moderation queue.',
      parameters: [uuidParam('id')],
      requestBody: { required: true, content: { 'image/webp': { schema: binary }, 'image/jpeg': { schema: binary } } },
      responses: {
        '201': { description: 'Stored', content: json('PhotoEnvelope') },
        '403': err('CSRF_INVALID'),
        '404': err('Not my surf session (NOT_FOUND)'),
        '409': err('3 photos already (CONFLICT), or the storage budget is reached (PHOTO_STORAGE_FULL)'),
        '413': err('Body above 300 kB (PAYLOAD_TOO_LARGE)'),
        '422': err('Not a WebP / JPEG of the declared type, or above 2000 px (VALIDATION_FAILED)'),
        ...common,
      },
    },
    get: {
      operationId: 'listSessionPhotos', tags: ['photos'], summary: 'Photo metadata of a surf session',
      description: 'The owner, super admins and moderators of the spot region; 404 for everybody else. Never the bytes.',
      parameters: [uuidParam('id')],
      responses: { '200': { description: 'Photos, oldest first', content: json('PhotoList') }, '404': err('Unknown or not allowed (NOT_FOUND)'), ...common },
    },
  },
  '/photos/{photoId}': {
    get: {
      operationId: 'getPhoto', tags: ['photos'], summary: 'The image bytes',
      description: 'Cache-Control private, max-age=86400, immutable; ETag = sha256 (304 on If-None-Match); X-Content-Type-Options nosniff; Content-Disposition inline. Same 404 for missing and not allowed.',
      parameters: [uuidParam('photoId')],
      responses: {
        '200': { description: 'Image', content: { 'image/webp': { schema: binary }, 'image/jpeg': { schema: binary } } },
        '304': { description: 'Not modified (If-None-Match matched)' },
        '404': err('Unknown or not allowed (NOT_FOUND)'),
        ...common,
      },
    },
    delete: {
      operationId: 'deletePhoto', tags: ['photos'], summary: 'Remove a photo of my surf session',
      parameters: [uuidParam('photoId')],
      responses: { '204': { description: 'Deleted' }, '403': err('CSRF_INVALID'), '404': err('Unknown or not mine (NOT_FOUND)'), ...common },
    },
  },
};

const object = (properties: Record<string, unknown>): Record<string, unknown> => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const int = { type: 'integer', minimum: 1 };

export const photoSchemas = {
  Photo: object({
    id: { type: 'string', format: 'uuid' },
    surfSessionId: { type: 'string', format: 'uuid' },
    mimeType: { type: 'string', enum: ['image/webp', 'image/jpeg'] },
    width: int,
    height: int,
    bytes: int,
    createdAt: { type: 'string', format: 'date-time' },
    url: { type: 'string', description: 'GET path of the image (same origin, cookie auth)' },
  }),
  PhotoEnvelope: object({ photo: { $ref: '#/components/schemas/Photo' } }),
  PhotoList: object({ items: { type: 'array', items: { $ref: '#/components/schemas/Photo' } } }),
};
