/**
 * LAYER    interface/presenters/terminal
 * ROLE     The /wave animation (task 028): a swell rolling across 76 columns, drawn with eighth blocks in the
 *          ocean gradient. waveFrame(t) is pure; the controller streams the frames (redrawn in place with
 *          cursor-up escapes) for a few seconds, well under the 10 s rule.
 */
import { GLYPH, OCEAN } from './ansi';
import type { Painter } from './ansi';

export const WAVE_ROWS = 9;
const WAVE_WIDTH = 76;
export const WAVE_FRAMES = 32;
export const WAVE_FRAME_MS = 140;

function surface(column: number, t: number): number {
  return 3.6 + 2.6 * Math.sin(column * 0.15 - t * 0.55) + 1.1 * Math.sin(column * 0.047 + t * 0.21) + 0.5 * Math.sin(column * 0.41 - t * 1.3);
}

/** One frame: WAVE_ROWS lines, top first. */
export function waveFrame(p: Painter, t: number): string[] {
  const lines: string[] = [];
  for (let row = WAVE_ROWS - 1; row >= 0; row -= 1) {
    // Runs of the same shade share one escape (-1 = blank), which keeps each frame small.
    const runs: { shade: number; text: string }[] = [];
    for (let column = 0; column < WAVE_WIDTH; column += 1) {
      const level = surface(column, t) - row;
      let cell = { shade: -1, glyph: ' ' };
      if (level > 0) {
        const crest = level < 1;
        const depth = Math.min(OCEAN.length - 1, Math.max(0, Math.round((row / WAVE_ROWS) * (OCEAN.length - 1)) + (crest ? 2 : 0)));
        cell = { shade: OCEAN[depth] ?? 39, glyph: crest ? (GLYPH.eighths[Math.max(1, Math.round(level * 8))] ?? GLYPH.full) : GLYPH.full };
      }
      const last = runs[runs.length - 1];
      if (last?.shade === cell.shade) last.text += cell.glyph;
      else runs.push({ shade: cell.shade, text: cell.glyph });
    }
    lines.push(`  ${runs.map((run) => (run.shade < 0 ? run.text : p.color(run.text, run.shade))).join('')}`);
  }
  return lines;
}
