/**
 * LAYER    docs
 * ROLE     OpenAPI fragment of the personal logbook summary (tasks 016, 022, contracts/openapi/surf-sessions.yaml 1.2.0).
 *          Merged by swaggerDefinition.ts.
 * RULES    Must describe exactly what surfSessionRoutes + SurfSessionController.summary return.
 */
const errorContent = { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } };
const err = (description: string): { description: string; content: typeof errorContent } => ({ description, content: errorContent });
const count = { type: 'integer', minimum: 0 };

export const logbookPaths = {
  '/surf-sessions/mine/summary': {
    get: {
      operationId: 'getMyLogbookSummary', tags: ['surf-sessions'], summary: 'My logbook summary',
      description: 'Totals over all my sessions, sessions and minutes for each of the last 12 UTC calendar months (oldest first, zero-filled), my most logged spot and my 5 latest sessions. Cache-Control: no-store.',
      responses: {
        '200': { description: 'Summary', content: { 'application/json': { schema: { $ref: '#/components/schemas/LogbookSummaryEnvelope' } } } },
        '401': err('Not signed in (UNAUTHENTICATED)'),
        '422': err('Unknown query parameter (VALIDATION_FAILED)'),
        '429': { $ref: '#/components/responses/RateLimited' },
      },
    },
  },
};

export const logbookSchemas = {
  LogbookSummaryEnvelope: {
    type: 'object', required: ['summary'],
    properties: {
      summary: {
        type: 'object',
        required: ['sessions', 'minutes', 'spots', 'pollutionReports', 'offSeasonSessions', 'offSeasonMinutes', 'firstSessionAt', 'byMonth', 'favoriteSpot', 'recent'],
        properties: {
          sessions: count, minutes: count,
          spots: { ...count, description: 'Distinct spots surfed' },
          pollutionReports: { ...count, description: 'Sessions where pollution other than none was reported' },
          offSeasonSessions: { ...count, description: 'Sessions started outside the bathing season (UTC months June-September are the season)' },
          offSeasonMinutes: count,
          firstSessionAt: { type: 'string', format: 'date-time', nullable: true },
          byMonth: { type: 'array', minItems: 12, maxItems: 12, items: { type: 'object', required: ['month', 'sessions', 'minutes'],
            properties: { month: { type: 'string', pattern: '^[0-9]{4}-[0-9]{2}$' }, sessions: count, minutes: count } } },
          favoriteSpot: { type: 'object', nullable: true, required: ['id', 'name', 'sessions'],
            properties: { id: { type: 'string', format: 'uuid' }, name: { type: 'string' }, sessions: { type: 'integer', minimum: 1 } } },
          recent: { type: 'array', maxItems: 5, items: { type: 'object', description: 'Session, as in contracts/openapi/surf-sessions.yaml' } },
        },
      },
    },
  },
};
