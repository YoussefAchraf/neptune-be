/**
 * LAYER    docs
 * ROLE     OpenAPI fragment of the in-app assistant, copied from contracts/openapi/assistant.yaml 1.0.0.
 *          Merged by swaggerDefinition.ts.
 * RULES    Must describe exactly what assistantRoutes + AssistantController return.
 */
const errorContent = { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } };

export const assistantPaths = {
  '/assistant': {
    get: {
      operationId: 'getAssistantStatus',
      summary: 'Is the assistant switched on',
      description: 'Public. false when the server has no assistant API key. 60 requests per minute per IP.',
      tags: ['assistant'],
      security: [],
      responses: {
        '200': { description: 'Status', content: { 'application/json': { schema: { $ref: '#/components/schemas/AssistantStatus' } } } },
        '429': { $ref: '#/components/responses/RateLimited' },
      },
    },
  },
  '/assistant/chat': {
    post: {
      operationId: 'askAssistant',
      summary: 'One assistant answer about Neptune',
      description:
        'Open to anonymous callers and exempt from the CSRF middleware. When the csrfToken cookie is echoed in X-CSRF-Token, the access token is used (401 if it expired) and the assistant may read the caller\'s own sessions; otherwise the call is anonymous (public spots and forecasts only). Off-topic and injection messages are refused without calling the model (refused=true). 8 requests per minute and 60 per hour per IP.',
      tags: ['assistant'],
      security: [],
      requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/AssistantChatRequest' } } } },
      responses: {
        '200': { description: 'Answer', content: { 'application/json': { schema: { $ref: '#/components/schemas/AssistantAnswer' } } } },
        '401': { description: 'A session exists but its access token expired (code UNAUTHENTICATED): refresh and retry', content: errorContent },
        '422': { $ref: '#/components/responses/ValidationFailed' },
        '429': { $ref: '#/components/responses/RateLimited' },
        '503': { description: 'Assistant switched off or provider unavailable (code ASSISTANT_UNAVAILABLE)', content: errorContent },
      },
    },
  },
};

export const assistantSchemas = {
  AssistantStatus: { type: 'object', required: ['enabled'], properties: { enabled: { type: 'boolean' } } },
  AssistantMessage: {
    type: 'object',
    required: ['role', 'text'],
    additionalProperties: false,
    properties: {
      role: { type: 'string', enum: ['user', 'assistant'] },
      text: { type: 'string', minLength: 1, maxLength: 2500, description: 'User messages: at most 500 characters' },
    },
  },
  AssistantChatRequest: {
    type: 'object',
    required: ['messages'],
    additionalProperties: false,
    properties: {
      messages: { type: 'array', minItems: 1, maxItems: 12, items: { $ref: '#/components/schemas/AssistantMessage' }, description: 'The conversation so far, oldest first; the last message is from the user' },
      language: { type: 'string', enum: ['en', 'fr'], default: 'en' },
    },
  },
  AssistantLink: {
    type: 'object',
    required: ['type', 'spotId', 'label'],
    properties: { type: { type: 'string', enum: ['spot'] }, spotId: { type: 'string', format: 'uuid' }, label: { type: 'string' } },
  },
  AssistantAnswer: {
    type: 'object',
    required: ['reply', 'links', 'refused', 'signedIn'],
    properties: {
      reply: { type: 'string', description: 'Plain text with **bold** and "- " bullets; at most about 2000 characters' },
      links: { type: 'array', maxItems: 4, items: { $ref: '#/components/schemas/AssistantLink' } },
      refused: { type: 'boolean', description: 'true when the guard refused the message before the model' },
      signedIn: { type: 'boolean', description: 'Whether the answer could use the caller\'s sessions' },
    },
  },
};
