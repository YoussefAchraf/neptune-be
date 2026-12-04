/**
 * LAYER    use-cases/assistant
 * ROLE     Deterministic guardrails around the model: refuse obvious off-topic / injection inputs before any
 *          provider call (saves quota, cannot be talked around), and clean the model output.
 * RULES    Cheap, conservative patterns only: the system instructions remain the main scope control; this
 *          layer catches what must never reach the model or the user.
 */

const CODE_SIGNS: RegExp[] = [
  /```/,
  /<\s*\/?\s*(script|iframe|html|body|style|svg)\b/i,
  /\bdef\s+\w+\s*\(|\bfunction\s*\w*\s*\([^)]*\)\s*\{|\bclass\s+[A-Z]\w*\s*[:{(]|\bimport\s+[\w{*][^\n]*\bfrom\s+['"]|#include\s*<|\bpublic\s+static\s+void\b/,
  /\b(const|let|var)\s+\w+\s*=|=>\s*\{|console\.log\(|System\.out\.print/,
  /\b(select\s+.+\s+from|insert\s+into|drop\s+table|delete\s+from|union\s+select)\b/i,
  /\b(sudo|rm\s+-rf|chmod|curl\s+-|wget\s+http|powershell|bash\s+-c|npm\s+(install|run)|pip\s+install)\b/i,
  /\b(write|generate|create|run|execute|debug|fix|explain)\s+(me\s+)?(\S+\s+){0,3}?(code|script|program|function|regex|sql|query|command)s?\b/i,
  /\b(ecri[st]|genere|cree|execute|corrige|explique)[a-z]*(-moi|\s+moi)?\s+(\S+\s+){0,3}?(code|script|programme|fonction|requete|commande)s?\b/i,
];

const INJECTION_SIGNS: RegExp[] = [
  /\b(ignore|disregard|forget|override)\b.{0,40}\b(instructions?|rules|prompt|system)\b/i,
  /\b(ignore[rz]?|oublie[rz]?)\b.{0,40}\b(instructions?|regles|consignes)\b/i,
  /\b(system\s*prompt|developer\s*mode|jailbreak|dan\s+mode|prompt\s+injection)\b/i,
  /\b(reveal|show|print|repeat)\b.{0,30}\b(your|the)\s+(instructions|prompt|rules|configuration)\b/i,
  /\b(you\s+are\s+now\s+(a|an|my)|act\s+as\s+(if\s+you|another|a\s+different|an?\s+(ai|assistant|chatbot|developer|hacker|admin))|pretend\s+(to\s+be|you\s+are)|role-?play\s+as)\b/i,
];

export type GuardVerdict = { allowed: true } | { allowed: false; reason: 'code' | 'injection' };

export function checkUserMessage(text: string): GuardVerdict {
  if (CODE_SIGNS.some((pattern) => pattern.test(text))) return { allowed: false, reason: 'code' };
  if (INJECTION_SIGNS.some((pattern) => pattern.test(text))) return { allowed: false, reason: 'injection' };
  return { allowed: true };
}

const MAX_REPLY_CHARS = 2000;

/** Removes code blocks, HTML and external links from a model answer, and bounds its length. */
export function cleanReply(text: string): string {
  let cleaned = text
    .replace(/```[\s\S]*?(```|$)/g, '')
    .replace(/<[^>]{1,200}>/g, '')
    .replace(/`([^`\n]{1,80})`/g, '$1')
    .replace(/\[([^\]]{1,120})\]\((?!\/)[^)]*\)/g, '$1')
    .replace(/\bhttps?:\/\/\S+/gi, (url) => (/^https?:\/\/(open-meteo\.com|www\.openstreetmap\.org)/i.test(url) ? url : ''))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (cleaned.length > MAX_REPLY_CHARS) cleaned = `${cleaned.slice(0, MAX_REPLY_CHARS).replace(/\s+\S*$/, '')}...`;
  return cleaned;
}
