/**
 * LAYER    docs
 * ROLE     OpenAPI fragment of the community water-quality signal (task 021, contracts/openapi/spots.yaml 1.2.0).
 *          Merged by swaggerDefinition.ts.
 * RULES    Must describe exactly what spotRoutes + SpotController.signals / signal return.
 */
const errorContent = { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } };
const err = (description: string): { description: string; content: typeof errorContent } => ({ description, content: errorContent });
const json = (ref: string): Record<string, { schema: { $ref: string } }> => ({ 'application/json': { schema: { $ref: `#/components/schemas/${ref}` } } });
const count = { type: 'integer', minimum: 0 };
const common = { '422': err('Invalid parameter (VALIDATION_FAILED)'), '429': { $ref: '#/components/responses/RateLimited' } };

export const spotSignalPaths = {
  '/spots/signals': {
    get: {
      operationId: 'listSpotSignals', tags: ['spots'], summary: 'Verified spots with pollution reported in the last 72 hours', security: [],
      description: 'Public, anonymous counts for the map badges. A report is a session with a pollution level other than none; sessions rejected by a moderator are not counted. Most recent first, at most 500.',
      responses: { '200': { description: 'Recent signals', content: json('SpotSignalList') }, ...common },
    },
  },
  '/spots/{spotId}/signal': {
    get: {
      operationId: 'getSpotSignal', tags: ['spots'], summary: 'Community water-quality signal of one verified spot', security: [],
      description: 'Pollution reports of the last 72 hours, pollution and symptoms over 30 days. Symptom counts only from 5 reports (suppressed below); health is null while the health features are off.',
      parameters: [{ name: 'spotId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: { '200': { description: 'The signal', content: json('SpotSignalEnvelope') }, '404': err('Unknown or not verified spot (NOT_FOUND)'), ...common },
    },
  },
};

export const spotSignalSchemas = {
  SpotSignalList: {
    type: 'object', required: ['recentHours', 'items'],
    properties: {
      recentHours: { type: 'integer', example: 72 },
      items: { type: 'array', maxItems: 500, items: { type: 'object', required: ['spotId', 'reports', 'latestAt'],
        properties: { spotId: { type: 'string', format: 'uuid' }, reports: { type: 'integer', minimum: 1 }, latestAt: { type: 'string', format: 'date-time' } } } },
    },
  },
  SpotSignalEnvelope: {
    type: 'object', required: ['signal'],
    properties: {
      signal: {
        type: 'object',
        required: ['spotId', 'recentHours', 'trendDays', 'recentReports', 'latestReportAt', 'sessions', 'pollutionReports', 'types', 'health'],
        properties: {
          spotId: { type: 'string', format: 'uuid' }, recentHours: { type: 'integer' }, trendDays: { type: 'integer' },
          recentReports: count, latestReportAt: { type: 'string', format: 'date-time', nullable: true }, sessions: count, pollutionReports: count,
          types: { type: 'object', required: ['debris', 'chemical', 'bacteriological'], properties: { debris: count, chemical: count, bacteriological: count } },
          health: { type: 'object', nullable: true, required: ['minGroupSize', 'suppressed'],
            properties: { minGroupSize: { type: 'integer' }, suppressed: { type: 'boolean' }, reports: count, otitis: count, gastroenteritis: count, skinIrritation: count, none: count } },
        },
      },
    },
  },
};
