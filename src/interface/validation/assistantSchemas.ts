/**
 * LAYER    interface/validation
 * ROLE     Validates assistant.yaml requests: a short conversation (the client keeps the history) ending with
 *          the user's message.
 */
import { z } from 'zod';

const userMessage = z.strictObject({ role: z.literal('user'), text: z.string().trim().min(1).max(500) });
const assistantMessage = z.strictObject({ role: z.literal('assistant'), text: z.string().trim().min(1).max(2500) });

export const assistantChatSchema = z.strictObject({
  messages: z.array(z.discriminatedUnion('role', [userMessage, assistantMessage])).min(1).max(12)
    .refine((messages) => messages.at(-1)?.role === 'user', { message: 'validation.lastMessageFromUser' }),
  language: z.enum(['en', 'fr']).default('en'),
});

export const emptyAssistantQuerySchema = z.strictObject({});
export type AssistantChatBody = z.infer<typeof assistantChatSchema>;
