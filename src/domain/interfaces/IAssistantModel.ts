/**
 * LAYER    domain/interfaces
 * ROLE     A chat model that answers with function calling. The adapter owns the provider protocol (request
 *          shape, tool-call round trips, provider-specific state); the use case owns the instructions, the
 *          tools and what each tool may read.
 * RULES    The model never touches data directly: it can only ask for a declared tool, and runTool decides.
 */

export interface IAssistantMessage {
  role: 'user' | 'assistant';
  text: string;
}

/** JSON-schema subset the providers accept for tool parameters. */
export interface IAssistantToolSchema {
  type: 'object';
  properties: Record<string, { type: 'string' | 'number' | 'integer'; description: string; enum?: string[] }>;
  required?: string[];
}

export interface IAssistantTool {
  name: string;
  description: string;
  parameters: IAssistantToolSchema;
}

export interface IAssistantRequest {
  instructions: string;
  history: IAssistantMessage[];
  tools: IAssistantTool[];
  /** Executes one tool call and returns a JSON-serializable result (errors are returned, not thrown). */
  runTool: (name: string, args: Record<string, unknown>) => Promise<unknown>;
  /** Upper bound on tool round trips before the model must answer. */
  maxToolRounds: number;
}

export interface IAssistantModel {
  /** The final text answer. Throws on provider failure (the use case maps it to ASSISTANT_UNAVAILABLE). */
  reply(request: IAssistantRequest): Promise<string>;
}
