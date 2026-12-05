/**
 * LAYER    interface/validation
 * ROLE     Input of the terminal version (task 028). Lenient on purpose (a person types it by hand): unknown query
 *          keys are ignored, the spot is a number, a slug or an id, and the report type accepts French and
 *          English words, several at once ("type=debris,chemical", repeated -d, or just -d "debris").
 * RULES    Shape only: a word that is not a known type is passed through, so the use case refuses it with
 *          VALIDATION_FAILED and the screen lists the accepted types.
 */
import { z } from 'zod';

const ALIASES: Record<string, string> = {
  debris: 'debris', dechet: 'debris', dechets: 'debris', waste: 'debris', plastic: 'debris', plastique: 'debris', trash: 'debris',
  chemical: 'chemical', chimique: 'chemical', hydrocarbure: 'chemical', hydrocarbures: 'chemical', oil: 'chemical', mousse: 'chemical', foam: 'chemical',
  bacteriological: 'bacteriological', bacterio: 'bacteriological', bacteria: 'bacteriological', bacterie: 'bacteriological', bacteries: 'bacteriological',
  sewage: 'bacteriological', egout: 'bacteriological', egouts: 'bacteriological',
};

export function normalizeTypeWord(word: string): string {
  const plain = word.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  return ALIASES[plain] ?? plain;
}

const word = z.string().max(200);

export const terminalQuerySchema = z.object({
  lang: z.enum(['fr', 'en']).optional().catch(undefined),
  color: z.enum(['0', '1', 'false', 'true', 'no', 'yes']).optional().catch(undefined),
});

export const terminalSpotParamsSchema = z.object({ spot: z.string().trim().min(1).max(80) });

/** Form body of POST /spots/:spot/report: { type: "debris" } or { type: [...] } or { debris: "" }. */
export const terminalReportBodySchema = z.record(z.string().max(40), z.union([word, z.array(word).max(5)]))
  .transform((body) => {
    const words = body['type'] !== undefined
      ? [body['type']].flat()
      : Object.keys(body);
    const types = words.flatMap((value) => value.split(/[\s,;+]+/)).filter(Boolean).map(normalizeTypeWord);
    return { types: [...new Set(types)].slice(0, 5) };
  });

export type TerminalQuery = z.infer<typeof terminalQuerySchema>;
export type TerminalSpotParams = z.infer<typeof terminalSpotParamsSchema>;
export type TerminalReportBody = z.infer<typeof terminalReportBodySchema>;
