// How long cards stay on the lens. The glasses keep each card this long, and the server lets the card that ended a line
// stand this long before a new message takes the lens, so what the wearer did can be read first.

/** A card with a fixed life, before the lens goes dark. */
export const LIFE_MS = {
  sent: 2500,
  notfound: 4000,
  gone: 2300,
  failed: 6000,
  error: 5000,
  offrecord: 4000,
} as const;

/**
 * A waiting draft stays on the lens this long after its draft event, less its age when it comes back. The server keeps it 5 s
 * more, so a send begun in its last seconds still goes; it reads what the lens still shows from this.
 */
export const DRAFT_LENS_MS = 55_000;

/** An answer, a message view, a new message or the home card: 6 s and 60 ms a character, from 8 to 25 s, the last 2 s of it leaving. */
export const READ = { base: 6000, letter: 60, least: 8000, most: 25_000, leaving: 2000 } as const;

/** The time to read texts shown on the lens, counted from when the lens shows them whole. */
export function readMs(texts: string[]): number {
  const letters = texts.reduce((sum, text) => sum + text.replace(/\s+/g, ' ').trim().length, 0);
  return Math.min(READ.most, Math.max(READ.least, READ.base + READ.letter * letters));
}

/** A whisper, an answer nobody asked for: 4 s and 50 ms a character of its answer, from 6 to 14 s. It does not dim first. */
export const WHISPER_READ = { base: 4000, letter: 50, least: 6000, most: 14_000 } as const;

/** How long a whisper stays, counted from when the lens shows its words whole. */
export function whisperMs(text: string): number {
  const letters = text.replace(/\s+/g, ' ').trim().length;
  return Math.min(WHISPER_READ.most, Math.max(WHISPER_READ.least, WHISPER_READ.base + WHISPER_READ.letter * letters));
}
