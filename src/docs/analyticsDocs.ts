/**
 * LAYER    docs
 * ROLE     OpenAPI fragment of the organization analytics and exports (tasks 011, 023, contracts/openapi/
 *          analytics.yaml 1.1.0). Merged by swaggerDefinition.ts.
 * RULES    Must describe exactly what analyticsRoutes + AnalyticsController + the use cases return.
 */
const json = (ref: string): Record<string, { schema: { $ref: string } }> => ({ 'application/json': { schema: { $ref: `#/components/schemas/${ref}` } } });
const errorContent = json('ErrorResponse');
const err = (description: string): { description: string; content: typeof errorContent } => ({ description, content: errorContent });
const common = {
  '401': err('Not signed in (code UNAUTHENTICATED)'),
  '404': err('Unknown organization, or the caller is not a member (same answer, code NOT_FOUND)'),
  '422': err('Invalid dates, from >= to, a range over 2 years, or an unknown parameter (VALIDATION_FAILED)'),
  '402': err('Paid subscription canceled: analytics and exports paused (SUBSCRIPTION_INACTIVE, task 012)'),
  '429': { $ref: '#/components/responses/RateLimited' },
};
const parameters = [
  { name: 'orgSlug', in: 'path', required: true, schema: { type: 'string' } },
  { name: 'from', in: 'query', required: true, description: 'First UTC day (inclusive)', schema: { type: 'string', format: 'date' } },
  { name: 'to', in: 'query', required: true, description: 'Last UTC day (exclusive); at most 2 years after from', schema: { type: 'string', format: 'date' } },
  { name: 'spotId', in: 'query', required: false, schema: { type: 'string', format: 'uuid' } },
];
const section = (operationId: string, summary: string, schema: string, description?: string): Record<string, unknown> => ({
  get: { operationId, tags: ['analytics'], summary, ...(description ? { description } : {}), parameters, responses: { '200': { description: 'Aggregates', content: json(schema) }, ...common } },
});
const visibility = 'Sessions at spots in the organization regions (ngo_free: every region), started in [from, to).';

export const analyticsPaths = {
  '/orgs/{orgSlug}/analytics/summary': section('getAnalyticsSummary', 'Sessions, exposure, active spots, contributors, average crowd', 'AnalyticsSummaryEnvelope', visibility),
  '/orgs/{orgSlug}/analytics/spots': section('getAnalyticsSpots', 'Per-spot aggregates with coordinates (map), most active first, max 500', 'SpotAggregates', visibility),
  '/orgs/{orgSlug}/analytics/exposure-by-month': section('getAnalyticsExposureByMonth', 'Sessions and exposure minutes per UTC month', 'MonthAggregates', visibility),
  '/orgs/{orgSlug}/analytics/products': section('getAnalyticsProducts', 'Sessions per product used that day', 'KeyCounts', visibility),
  '/orgs/{orgSlug}/analytics/pollution': section('getAnalyticsPollution', 'Sessions per visible pollution level and type', 'PollutionAggregates', visibility),
  '/orgs/{orgSlug}/analytics/health': section('getAnalyticsHealth', 'Health check-ins per month (aggregates only)',
    'HealthAggregates', `${visibility} A month with fewer than minGroupSize (5) reports is suppressed: no counts, excluded from totals.`),
  '/orgs/{orgSlug}/analytics/advocacy': {
    get: {
      operationId: 'getAdvocacyReport', tags: ['analytics'], summary: 'Year-round advocacy report: inside vs outside the bathing season (task 023)',
      description: `${visibility.replace('started in [from, to)', 'started in the UTC calendar year')} Bathing season = UTC months June to September (a Europe-wide approximation of the national seasons, Directive 2006/7/EC). Pollution reports exclude moderator-rejected sessions. Health halves sum only months with at least 5 reports and are suppressed below 5.`,
      parameters: [
        { name: 'orgSlug', in: 'path', required: true, schema: { type: 'string' } },
        { name: 'year', in: 'query', required: true, description: 'UTC calendar year, 2020 to the current year', schema: { type: 'integer', minimum: 2020 } },
      ],
      responses: { '200': { description: 'The report', content: json('AdvocacyReportEnvelope') }, ...common, '422': err('Missing year, before 2020 or in the future, or an unknown parameter (VALIDATION_FAILED)') },
    },
  },
  '/orgs/{orgSlug}/exports/surf-sessions.csv': {
    get: {
      operationId: 'exportOrganizationSessionsCsv', tags: ['analytics'], summary: 'Anonymized sessions as CSV (same columns as the platform export)',
      description: `${visibility} Random pseudonym per user per export, times rounded down to the hour, no health data; audited with the organization.`,
      parameters,
      responses: { '200': { description: 'CSV stream', content: { 'text/csv': { schema: { type: 'string' } } } }, ...common },
    },
  },
  '/orgs/{orgSlug}/exports/surf-sessions.geojson': {
    get: {
      operationId: 'exportOrganizationSessionsGeojson', tags: ['analytics'], summary: 'Anonymized sessions as a GeoJSON FeatureCollection (points at the spots)',
      description: 'Same rows and properties as the CSV; geometry = the spot coordinates [lng, lat].',
      parameters,
      responses: { '200': { description: 'GeoJSON stream', content: { 'application/geo+json': { schema: { type: 'object' } } } }, ...common },
    },
  },
};

const int = { type: 'integer', minimum: 0 };
const avg = { type: 'number', nullable: true };
const object = (properties: Record<string, unknown>): Record<string, unknown> => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const list = (ref: string): Record<string, unknown> => object({ items: { type: 'array', items: { $ref: `#/components/schemas/${ref}` } } });

export const analyticsSchemas = {
  AnalyticsSummaryEnvelope: object({
    summary: object({
      sessions: int, exposureMinutes: int, activeSpots: int, contributors: int,
      averages: object({ swimmers: avg, watermen: avg, fishingBoats: avg, leisureBoats: avg, sailingBoats: avg }),
    }),
  }),
  SpotAggregate: object({
    spotId: { type: 'string', format: 'uuid' }, name: { type: 'string' }, city: { type: 'string' }, countryCode: { type: 'string' },
    adminAreaCode: { type: 'string' }, lat: { type: 'number' }, lng: { type: 'number' }, sessions: int, exposureMinutes: int, pollutedSessions: int,
  }),
  SpotAggregates: list('SpotAggregate'),
  MonthAggregate: object({ month: { type: 'string', pattern: '^[0-9]{4}-[0-9]{2}$' }, sessions: int, exposureMinutes: int }),
  MonthAggregates: list('MonthAggregate'),
  KeyCount: object({ key: { type: 'string' }, sessions: int }),
  KeyCounts: list('KeyCount'),
  PollutionAggregates: object({ levels: { type: 'array', items: { $ref: '#/components/schemas/KeyCount' } }, types: { type: 'array', items: { $ref: '#/components/schemas/KeyCount' } } }),
  HealthCounts: object({ reports: int, otitis: int, gastroenteritis: int, skinIrritation: int, none: int }),
  HealthBucket: {
    oneOf: [
      { allOf: [object({ month: { type: 'string' } }), { $ref: '#/components/schemas/HealthCounts' }] },
      object({ month: { type: 'string' }, suppressed: { type: 'boolean', enum: [true] } }),
    ],
  },
  HealthAggregates: object({ minGroupSize: { type: 'integer', enum: [5] }, totals: { $ref: '#/components/schemas/HealthCounts' }, buckets: { type: 'array', items: { $ref: '#/components/schemas/HealthBucket' } } }),
  SeasonHalf: object({ sessions: int, exposureMinutes: int, contributors: int, pollutionReports: int, types: object({ debris: int, chemical: int, bacteriological: int }) }),
  HealthHalf: {
    oneOf: [
      object({ suppressed: { type: 'boolean', enum: [true] } }),
      object({ suppressed: { type: 'boolean', enum: [false] }, reports: int, otitis: int, gastroenteritis: int, skinIrritation: int, none: int }),
    ],
  },
  AdvocacyReportEnvelope: object({
    report: object({
      year: { type: 'integer' },
      organization: object({ name: { type: 'string' }, slug: { type: 'string' } }),
      regions: { type: 'array', nullable: true, items: object({ countryCode: { type: 'string' }, adminAreaCode: { type: 'string' } }) },
      bathingSeason: object({ firstMonth: { type: 'integer', enum: [6] }, lastMonth: { type: 'integer', enum: [9] } }),
      minGroupSize: { type: 'integer', enum: [5] },
      inSeason: { $ref: '#/components/schemas/SeasonHalf' },
      offSeason: { $ref: '#/components/schemas/SeasonHalf' },
      offSeasonShare: object({ sessions: { type: 'number', nullable: true }, exposure: { type: 'number', nullable: true }, pollutionReports: { type: 'number', nullable: true } }),
      months: { type: 'array', minItems: 12, maxItems: 12, items: object({ month: { type: 'string' }, inSeason: { type: 'boolean' }, sessions: int, exposureMinutes: int, pollutionReports: int }) },
      topOffSeasonSpots: { type: 'array', maxItems: 5, items: object({ name: { type: 'string' }, city: { type: 'string' }, countryCode: { type: 'string' }, sessions: int, exposureMinutes: int, pollutionReports: int }) },
      health: object({ inSeason: { $ref: '#/components/schemas/HealthHalf' }, offSeason: { $ref: '#/components/schemas/HealthHalf' } }),
      generatedAt: { type: 'string', format: 'date-time' },
    }),
  }),
};
