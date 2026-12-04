/**
 * TEST UNIT  The Generative Language adapter: key in a header, tool round trip with the model turn echoed
 * unchanged, thought parts hidden, last round without tools, provider errors raised.
 */
import { GenerativeLanguageAssistantModel } from '../../src/infrastructure/services/GenerativeLanguageAssistantModel';

type Call = { url: string; init: RequestInit };

function mockFetch(bodies: unknown[], status = 200): Call[] {
  const calls: Call[] = [];
  jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(bodies.shift() ?? {}), { status });
  });
  return calls;
}

const tool = { name: 'search_spots', description: 'd', parameters: { type: 'object' as const, properties: { query: { type: 'string' as const, description: 'q' } } } };

afterEach(() => jest.restoreAllMocks());

it('runs a tool call and returns the final text', async () => {
  const modelTurn = { role: 'model', parts: [{ functionCall: { id: 'c1', name: 'search_spots', args: { query: 'Hoss' } }, thoughtSignature: 'sig' }] };
  const calls = mockFetch([
    { candidates: [{ content: modelTurn }] },
    { candidates: [{ content: { role: 'model', parts: [{ text: 'thinking', thought: true }, { text: 'Hossegor is ' }, { text: 'in Landes.' }] } }] },
  ]);
  const runTool = jest.fn().mockResolvedValue({ count: 1 });
  const model = new GenerativeLanguageAssistantModel('secret-key', 'test-model', 'https://api.example');
  const text = await model.reply({ instructions: 'sys', history: [{ role: 'user', text: 'Hossegor?' }], tools: [tool], runTool, maxToolRounds: 2 });

  expect(text).toBe('Hossegor is in Landes.');
  expect(runTool).toHaveBeenCalledWith('search_spots', { query: 'Hoss' });
  expect(calls[0]?.url).toBe('https://api.example/v1beta/models/test-model:generateContent');
  expect(calls[0]?.url).not.toContain('secret-key');
  expect((calls[0]?.init.headers as Record<string, string>)['x-goog-api-key']).toBe('secret-key');
  const second = JSON.parse(String(calls[1]?.init.body));
  expect(second.contents[1]).toEqual(modelTurn);
  expect(second.contents[2]).toEqual({ role: 'user', parts: [{ functionResponse: { id: 'c1', name: 'search_spots', response: { result: { count: 1 } } } }] });
});

it('sends no tools on the last round', async () => {
  const calls = mockFetch([{ candidates: [{ content: { role: 'model', parts: [{ text: 'ok' }] } }] }]);
  const model = new GenerativeLanguageAssistantModel('k', 'm', 'https://api.example');
  await model.reply({ instructions: 's', history: [{ role: 'user', text: 'hi' }], tools: [tool], runTool: jest.fn(), maxToolRounds: 0 });
  expect(JSON.parse(String(calls[0]?.init.body)).tools).toBeUndefined();
});

it('raises provider errors with the status, without retrying a 4xx', async () => {
  const calls = mockFetch([{ error: {} }], 429);
  const model = new GenerativeLanguageAssistantModel('k', 'm', 'https://api.example', 1000, 0);
  await expect(model.reply({ instructions: 's', history: [{ role: 'user', text: 'hi' }], tools: [], runTool: jest.fn(), maxToolRounds: 1 }))
    .rejects.toMatchObject({ name: 'AssistantProviderError', status: 429 });
  expect(calls).toHaveLength(1);
});

it('retries a failed connection', async () => {
  let attempts = 0;
  jest.spyOn(global, 'fetch').mockImplementation(async () => {
    attempts += 1;
    if (attempts < 3) throw new TypeError('fetch failed');
    return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'ok' }] } }] }));
  });
  const model = new GenerativeLanguageAssistantModel('k', 'm', 'https://api.example', 1000, 0);
  await expect(model.reply({ instructions: 's', history: [{ role: 'user', text: 'hi' }], tools: [], runTool: jest.fn(), maxToolRounds: 1 })).resolves.toBe('ok');
  expect(attempts).toBe(3);
});
