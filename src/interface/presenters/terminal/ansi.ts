/**
 * LAYER    interface/presenters/terminal
 * ROLE     Text layout for the terminal version (task 028): ANSI colors (switchable), visible width, padding,
 *          truncation and the box / block characters. Pure functions, no I/O.
 * RULES    Every screen fits WIDTH (80) visible columns. Visible width ignores ANSI escapes and counts one column
 *          per code point: screens only use Latin letters, box-drawing and block elements (all one column wide).
 *          Non-ASCII characters are written as escapes here (ASCII-only source).
 */
export const WIDTH = 80;

const ESC = '\u001b[';
// eslint-disable-next-line no-control-regex -- matching the ESC byte of ANSI sequences is the point
const ANSI_PATTERN = /\u001b\[[0-9;?]*[A-Za-z]/g;

export const GLYPH = {
  h: '─', v: '│', tl: '╭', tr: '╮', bl: '╰', br: '╯',
  hHeavy: '━', dot: '●', ring: '○', mid: '·', ellipsis: '…', dash: '–',
  arrow: '→', tick: '┤', axis: '└', degree: '°', full: '█', light: '░', wave: '∼',
  /** Eighth blocks, from empty to full: 0 to 8 eighths. */
  eighths: [' ', '▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'],
} as const;

export type Tone = 'bold' | 'dim' | 'italic' | 'underline' | 'red' | 'green' | 'yellow' | 'blue' | 'magenta' | 'cyan' | 'white' | 'gray' | 'sea' | 'foam' | 'sand';

const TONES: Record<Tone, string> = {
  bold: '1', dim: '2', italic: '3', underline: '4',
  red: '38;5;203', green: '38;5;78', yellow: '38;5;221', blue: '38;5;39', magenta: '38;5;176', cyan: '38;5;80',
  white: '97', gray: '38;5;245', sea: '38;5;32', foam: '38;5;153', sand: '38;5;180',
};

/** Ocean gradient (256-color palette), deep to light: the logo and the wave bars. */
export const OCEAN = [24, 25, 26, 27, 32, 33, 38, 39, 45, 51, 87, 123, 159, 195] as const;

export class Painter {
  constructor(readonly enabled: boolean) {}

  paint(text: string, ...tones: Tone[]): string {
    if (!this.enabled || tones.length === 0 || text.length === 0) return text;
    return `${ESC}${tones.map((tone) => TONES[tone]).join(';')}m${text}${ESC}0m`;
  }

  /** One 256-color foreground (gradients). */
  color(text: string, code: number, bold = false): string {
    if (!this.enabled || text.length === 0) return text;
    return `${ESC}${bold ? '1;' : ''}38;5;${code}m${text}${ESC}0m`;
  }
}

export function stripAnsi(text: string): string {
  return text.replace(ANSI_PATTERN, '');
}

export function visibleWidth(text: string): number {
  return [...stripAnsi(text)].length;
}

/** Cuts plain text to `width` columns, ending with an ellipsis when cut. */
export function truncate(text: string, width: number): string {
  const chars = [...text];
  if (chars.length <= width) return text;
  return `${chars.slice(0, Math.max(0, width - 1)).join('')}${GLYPH.ellipsis}`;
}

export function padEnd(text: string, width: number): string {
  return text + ' '.repeat(Math.max(0, width - visibleWidth(text)));
}

export function padStart(text: string, width: number): string {
  return ' '.repeat(Math.max(0, width - visibleWidth(text))) + text;
}

export function center(text: string, width: number): string {
  const space = Math.max(0, width - visibleWidth(text));
  const left = Math.floor(space / 2);
  return ' '.repeat(left) + text + ' '.repeat(space - left);
}

/** Wraps plain text on spaces to lines of at most `width` columns (a longer word is cut). */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if ([...candidate].length <= width) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = truncate(word, width);
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** A section title: bold label, an optional gray note, then a thin rule to the right edge. */
export function rule(p: Painter, label: string, note = '', indent = 2): string {
  const head = ` ${label} `;
  const tail = note ? `${note} ` : '';
  const rest = Math.max(0, WIDTH - indent - visibleWidth(head) - visibleWidth(tail) - 1);
  return `${' '.repeat(indent)}${p.paint(GLYPH.h, 'sea')}${p.paint(head, 'bold', 'foam')}${p.paint(tail, 'gray')}${p.paint(GLYPH.h.repeat(rest), 'sea')}`;
}

/** A rounded box around lines; the inner width is WIDTH - 2 * indent - 4. */
export function box(p: Painter, lines: string[], indent = 1, tone: Tone = 'sea'): string[] {
  const inner = WIDTH - indent * 2 - 4;
  const pad = ' '.repeat(indent);
  return [
    `${pad}${p.paint(GLYPH.tl + GLYPH.h.repeat(inner + 2) + GLYPH.tr, tone)}`,
    ...lines.map((line) => `${pad}${p.paint(GLYPH.v, tone)} ${padEnd(line, inner)} ${p.paint(GLYPH.v, tone)}`),
    `${pad}${p.paint(GLYPH.bl + GLYPH.h.repeat(inner + 2) + GLYPH.br, tone)}`,
  ];
}

/** A horizontal bar of `width` cells for value / max (full blocks, then light shade). */
export function bar(p: Painter, value: number, max: number, width: number, tone: Tone): string {
  const filled = max > 0 ? Math.round((Math.min(value, max) / max) * width) : 0;
  return p.paint(GLYPH.full.repeat(filled), tone) + p.paint(GLYPH.light.repeat(width - filled), 'gray');
}
