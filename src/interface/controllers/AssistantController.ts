/**
 * LAYER    interface/controllers
 * ROLE     Assistant status and chat (assistant.yaml).
 */
import type { Request, Response } from 'express';
import type { AskAssistantUseCase } from '../../use-cases/assistant/commands/AskAssistantUseCase';
import { optionalUser } from '../middlewares/authenticateMiddleware';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import type { AssistantChatBody } from '../validation/assistantSchemas';

export class AssistantController {
  constructor(private readonly ask: AskAssistantUseCase) {}

  status(_req: Request, res: Response): void {
    res.set('Cache-Control', 'no-store').json({ enabled: this.ask.enabled });
  }

  async chat(_req: Request, res: Response): Promise<void> {
    const { messages, language } = validatedInput<AssistantChatBody>(res, 'body');
    const user = optionalUser(res);
    const answer = await this.ask.execute({ messages, language, userId: user?.userId ?? null });
    res.set('Cache-Control', 'no-store').json({ ...answer, signedIn: user !== null });
  }
}
