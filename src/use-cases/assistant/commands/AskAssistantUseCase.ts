/**
 * LAYER    use-cases/assistant/commands
 * ROLE     One assistant answer: deterministic guard on the last user message, then the model with the
 *          Neptune instructions and the tools this caller may use, then output cleaning and spot links.
 * RULES    Anonymous callers get public tools only; signed-in callers also read THEIR sessions (user id from the
 *          verified token). Provider failures become 503 ASSISTANT_UNAVAILABLE. Contents are never logged.
 */
import { AppError } from '../../../domain/errors/AppError';
import { ERROR_CODES } from '../../../domain/errors/errorCodes';
import type { IAssistantMessage, IAssistantModel } from '../../../domain/interfaces/IAssistantModel';
import type { IClock } from '../../../domain/interfaces/IClock';
import type { ILogger } from '../../../domain/interfaces/ILogger';
import type { ISpotReadRepository } from '../../../domain/interfaces/ISpotReadRepository';
import type { ISurfSessionRepository } from '../../../domain/interfaces/ISurfSessionRepository';
import type { GetSpotForecastUseCase } from '../../spots/queries/GetSpotForecastUseCase';
import { checkUserMessage, cleanReply } from '../assistantGuard';
import { assistantInstructions, EMPTY_REPLY, OFF_TOPIC_REPLY } from '../assistantInstructions';
import { createAssistantTools } from '../AssistantTools';
import type { IAssistantLink } from '../AssistantTools';

export interface IAskAssistantInput {
  messages: IAssistantMessage[];
  language: 'en' | 'fr';
  userId: string | null;
}

export interface IAssistantAnswer {
  reply: string;
  links: IAssistantLink[];
  refused: boolean;
}

const MAX_TOOL_ROUNDS = 4;

export class AskAssistantUseCase {
  constructor(private readonly model: IAssistantModel | null, private readonly spots: ISpotReadRepository,
    private readonly forecasts: GetSpotForecastUseCase, private readonly sessions: ISurfSessionRepository,
    private readonly clock: IClock, private readonly logger: ILogger) {}

  get enabled(): boolean {
    return this.model !== null;
  }

  async execute(input: IAskAssistantInput): Promise<IAssistantAnswer> {
    if (!this.model) throw unavailable();
    const last = input.messages.at(-1);
    if (!last || last.role !== 'user') throw AppError.validation({ messages: 'validation.lastMessageFromUser' });

    // Every user turn is checked, so an earlier message cannot smuggle an instruction past the guard.
    const blocked = input.messages.filter((message) => message.role === 'user').map((message) => checkUserMessage(message.text)).find((verdict) => !verdict.allowed);
    if (blocked && !blocked.allowed) {
      this.logger.info('assistant.refused', { reason: blocked.reason, signedIn: input.userId !== null });
      return { reply: OFF_TOPIC_REPLY[input.language], links: [], refused: true };
    }

    const now = this.clock.now();
    const tools = createAssistantTools({ spots: this.spots, forecasts: this.forecasts, sessions: this.sessions, userId: input.userId, now });
    const started = Date.now();
    let raw: string;
    try {
      raw = await this.model.reply({
        instructions: assistantInstructions({ language: input.language, signedIn: input.userId !== null, todayIso: now.toISOString().slice(0, 10) }),
        history: input.messages,
        tools: tools.declarations,
        runTool: (name, args) => tools.run(name, args),
        maxToolRounds: MAX_TOOL_ROUNDS,
      });
    } catch (error) {
      this.logger.warn('assistant.provider_failed', { status: (error as { status?: number }).status ?? null, tools: tools.calls });
      throw unavailable();
    }
    const reply = cleanReply(raw);
    this.logger.info('assistant.answered', { tools: tools.calls, ms: Date.now() - started, signedIn: input.userId !== null, empty: reply.length === 0 });
    if (reply.length === 0) return { reply: EMPTY_REPLY[input.language], links: [], refused: false };
    return { reply, links: tools.linksFor(reply), refused: false };
  }
}

function unavailable(): AppError {
  return new AppError(ERROR_CODES.ASSISTANT_UNAVAILABLE, 'Assistant unavailable', 503);
}
