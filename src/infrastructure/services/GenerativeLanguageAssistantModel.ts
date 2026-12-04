/**
 * LAYER    infrastructure/services
 * ROLE     IAssistantModel over the Generative Language REST API (models/{model}:generateContent) with
 *          function calling. Model turns are sent back unchanged (they can carry thought signatures the
 *          API requires on the next request).
 * RULES    The API key travels in the x-goog-api-key header, never in a URL or a log line. 45 s per call.
 *          Message contents are never logged.
 */
import { z } from 'zod';
import type { IAssistantModel, IAssistantRequest } from '../../domain/interfaces/IAssistantModel';

interface IPart {
  text?: string;
  functionCall?: { id?: string; name: string; args?: Record<string, unknown> };
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> };
  [key: string]: unknown;
}

interface IContent {
  role: 'user' | 'model';
  parts: IPart[];
}

const responseSchema = z.object({
  candidates: z
    .array(z.object({ content: z.object({ role: z.string().optional(), parts: z.array(z.record(z.string(), z.unknown())).optional() }).optional(), finishReason: z.string().optional() }))
    .optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
});

export class AssistantProviderError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'AssistantProviderError';
  }
}

export class GenerativeLanguageAssistantModel implements IAssistantModel {
  constructor(private readonly apiKey: string, private readonly model: string, private readonly baseUrl: string,
    private readonly timeoutMs = 45_000, private readonly retryDelayMs = 400) {}

  async reply(request: IAssistantRequest): Promise<string> {
    const contents: IContent[] = request.history.map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.text }],
    }));
    for (let round = 0; round <= request.maxToolRounds; round += 1) {
      const allowTools = round < request.maxToolRounds;
      const content = await this.generate(request, contents, allowTools);
      const calls = content.parts.filter((part) => part.functionCall);
      if (calls.length === 0 || !allowTools) {
        return content.parts.map((part) => (typeof part.text === 'string' && part.thought !== true ? part.text : '')).join('').trim();
      }
      contents.push(content);
      const responses: IPart[] = [];
      for (const part of calls) {
        const call = part.functionCall as NonNullable<IPart['functionCall']>;
        const result = await request.runTool(call.name, call.args ?? {});
        responses.push({ functionResponse: { ...(call.id ? { id: call.id } : {}), name: call.name, response: { result } } });
      }
      contents.push({ role: 'user', parts: responses });
    }
    return '';
  }

  private async generate(request: IAssistantRequest, contents: IContent[], allowTools: boolean): Promise<IContent> {
    const url = `${this.baseUrl}/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    const body = {
      systemInstruction: { parts: [{ text: request.instructions }] },
      contents,
      ...(allowTools && request.tools.length > 0
        ? { tools: [{ functionDeclarations: request.tools }], toolConfig: { functionCallingConfig: { mode: 'AUTO' } } }
        : {}),
      generationConfig: { temperature: 0.3, maxOutputTokens: 1024 },
    };
    const response = await this.post(url, JSON.stringify(body));
    const parsed = responseSchema.safeParse(await response.json());
    if (!parsed.success) throw new AssistantProviderError('Assistant provider returned an unexpected payload');
    const candidate = parsed.data.candidates?.[0];
    if (!candidate?.content?.parts) {
      // Blocked by the provider's own safety filters, or an empty answer: no text to show.
      return { role: 'model', parts: [] };
    }
    return { role: 'model', parts: candidate.content.parts as IPart[] };
  }

  /**
   * POST with retries: the API host resolves to many addresses and some can be unreachable from a given network
   * (connect timeout), and 500/503 are transient. Up to 3 attempts; a 4xx or an exhausted retry is final.
   */
  private async post(url: string, body: string): Promise<Response> {
    let lastStatus: number | undefined;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
          body,
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        if (response.ok) return response;
        lastStatus = response.status;
        if (response.status !== 500 && response.status !== 503) break;
      } catch (error) {
        if ((error as Error).name === 'TimeoutError') throw new AssistantProviderError('Assistant provider timed out');
        lastStatus = undefined;
      }
      await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs * attempt));
    }
    throw new AssistantProviderError(lastStatus ? 'Assistant provider error' : 'Assistant provider unreachable', lastStatus);
  }
}
