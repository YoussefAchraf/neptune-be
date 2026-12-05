/**
 * LAYER    docs
 * ROLE     OpenAPI fragment of the terminal version of the site (task 028, contracts/openapi/terminal.yaml 1.0.0).
 *          Merged by swaggerDefinition.ts.
 * RULES    Must describe exactly what terminalRoutes + TerminalController answer: text/plain screens, never JSON.
 */
const text = (description: string): { description: string; content: Record<string, { schema: { type: string } }> } => ({
  description, content: { 'text/plain; charset=utf-8': { schema: { type: 'string' } } },
});
const query = [
  { name: 'lang', in: 'query', required: false, schema: { type: 'string', enum: ['fr', 'en'] }, description: 'Screen language (default fr, or en from Accept-Language)' },
  { name: 'color', in: 'query', required: false, schema: { type: 'string', enum: ['0', '1'] }, description: '0 = no ANSI colors' },
];
const spot = { name: 'spot', in: 'path', required: true, schema: { type: 'string', maxLength: 80 }, description: 'Number in the /spots list, slug of the name, or spot id' };
const errors = { '404': text('Unknown path or spot (text screen)'), '429': text('Rate limited (text screen)') };
const screen = (operationId: string, summary: string, description: string, parameters: unknown[] = query): Record<string, unknown> => ({
  get: { operationId, tags: ['terminal'], summary, description, security: [], parameters, responses: { '200': text('The screen, 80 columns'), ...errors } },
});

export const terminalPaths = {
  '/terminal/': screen('terminalHome', 'Terminal home: name, pitch, commands, live counters',
    'The frontend nginx sends a command-line client (curl, wget, HTTPie...) that does not accept text/html here: <site>/<path> becomes /v1/terminal/<path>.'),
  '/terminal/spots': screen('terminalSpots', 'Verified spots, numbered by name, with their 72-hour water status', 'Same catalog as GET /v1/spots.'),
  '/terminal/spots/{spot}': screen('terminalSpot', 'One spot: now, 24-hour swell chart, 7-day outlook, water-quality signal',
    'Forecast skipped after 4 s (the screen says so), so the answer stays under 10 s.', [spot, ...query]),
  '/terminal/signals': screen('terminalSignals', 'Spots with pollution reported in the last 72 hours', 'Same data as GET /v1/spots/signals.'),
  '/terminal/help': screen('terminalHelp', 'Help: commands, how to report, options, privacy', ''),
  '/terminal/wave': screen('terminalWave', 'Animated wave, streamed for about 4.5 s (a still frame with color=0)', ''),
  '/terminal/spots/{spot}/report': {
    post: {
      operationId: 'terminalReport', tags: ['terminal'], security: [],
      summary: 'Anonymous quick pollution report on a verified spot',
      description: 'curl -d "type=debris". Types debris, chemical, bacteriological (French words accepted), several with commas. No CSRF (no session is read), 5 per 10 minutes per client. Counted at once in the spot water-quality signal (map, spot page, terminal). No user, IP address or text stored; purged after 90 days.',
      parameters: [spot, ...query],
      requestBody: { required: true, content: { 'application/x-www-form-urlencoded': { schema: { type: 'object', properties: { type: { type: 'string', example: 'debris,chemical' } } } } } },
      responses: { '201': text('Receipt and the updated signal'), '422': text('Unknown pollution type (text screen)'), ...errors },
    },
  },
};
