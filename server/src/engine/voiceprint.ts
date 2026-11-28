// Whose voice a line in another voice is, by its print: the speaker embedding of the line's sound (3D-Speaker's ERes2Net, 192
// numbers, from Fidget's embedder) against the print of each voice the wearer's memory keeps, by cosine. A line is a kept voice
// only on good evidence: it has a second of sound or more, it reaches that voice's bar (barFor), and it is clearly closer to that
// voice than to the next one (NAME_GAP). In any doubt, and whenever the embedder does not answer, the line is someone's. A voice's
// print is the average of the prints of the lines it was surely known by, each weighed by its seconds of sound. Nothing of a line's
// sound is kept. Runs beside everything else, never on the lens's path; nothing of it is logged.
//
// The numbers, measured on 28 November on ten stock voices (five women, five men, with two groups of lookalikes), each print from one
// introduction, every line of 1 s or more against every set of four known voices (docs/measured.md has the tables):
// - a stranger's line scores 0.14 against a print on average (spread 0.12), the same voice 0.66;
// - the closest strangers are lookalikes: up to 0.51 against a print of 4 s of sound, and 0.60 against one of 10 s, since a print of
//   more sound draws a voice that only sounds alike closer too; so the bar rises with the print: 0.55 under 6 s (94.7 % of a known
//   voice's lines named right from a 4 s introduction), 0.60 under 9 s, 0.62 from there (93 to 95 % from 10 s), and no stranger
//   named in 9,576 trials at any of them;
// - the right voice stood at least 0.07 clear of the next known voice; asking 0.10 cost 0.4 of a point of lines named right.

export const NAME_BAR = 0.55;          // a line this close to a print of under 6 s of sound, or closer, is that voice
export const NAME_GAP = 0.1;           // and it must be this much closer to that voice than to the next known one
export const GROW_BAR = 0.6;           // a line this close, or closer, also joins that voice's print
export const LINE_MIN_SECS = 1;        // a line with less sound than this is too short to tell
export const PRINT_SECS_MAX = 12;      // the most seconds of sound one print stands for: past it, a new line still moves it

/** The bar a line must reach against a print of this many seconds of sound: 0.55 under 6 s, 0.6 under 9 s, 0.62 from there. */
export function barFor(secs: number): number {
  return secs < 6 ? NAME_BAR : secs < 9 ? 0.6 : 0.62;
}
export const EMBED_MS = 8_000;         // the embedder's answer later than this is none
export const EMBED_MAX_SECS = 10;      // the most sound the embedder takes: a longer line is heard by its last ten seconds
const BYTES_PER_SEC = 32_000;
const FRAME_BYTES = 640;               // 20 ms
const VOICED = 0.06;                   // a frame is voiced at this share of the loudest frame's level, or more
const KEEP_BEFORE_BYTES = 5 * FRAME_BYTES;   // sound kept before the first voiced frame
const KEEP_AFTER_BYTES = 8 * FRAME_BYTES;    // and after the last

/**
 * The sound without the silence before and after it: a line cut from the stream carries the pause around it, which is not the voice.
 * Nothing voiced is cut.
 */
export function trimmed(pcm: Uint8Array): Uint8Array {
  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength & ~1);
  const frames = Math.floor(view.byteLength / FRAME_BYTES);
  if (frames === 0) return pcm;
  const levels: number[] = [];
  for (let f = 0; f < frames; f += 1) {
    let sum = 0;
    for (let i = f * FRAME_BYTES; i < (f + 1) * FRAME_BYTES; i += 2) { const x = view.getInt16(i, true); sum += x * x; }
    levels.push(Math.sqrt(sum / (FRAME_BYTES / 2)));
  }
  const loudest = Math.max(...levels);
  if (loudest === 0) return pcm.subarray(0, 0);
  const first = levels.findIndex((l) => l >= loudest * VOICED);
  const last = levels.length - 1 - [...levels].reverse().findIndex((l) => l >= loudest * VOICED);
  const from = Math.max(0, first * FRAME_BYTES - KEEP_BEFORE_BYTES);
  const to = Math.min(view.byteLength, (last + 1) * FRAME_BYTES + KEEP_AFTER_BYTES);
  return pcm.subarray(from, to);
}

/** Turns sound (16 kHz 16-bit mono PCM, at most EMBED_MAX_SECS) into its print, length 1; null when the embedder did not answer. */
export type Embed = (pcm: Uint8Array) => Promise<Float32Array | null>;

/** A kept voice with a print: how many seconds of sound it averages. */
export interface Printed { id: string; print: Float32Array; secs: number }

export function cosine(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let x = 0;
  let y = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    dot += a[i] * b[i];
    x += a[i] * a[i];
    y += b[i] * b[i];
  }
  return x === 0 || y === 0 ? 0 : dot / Math.sqrt(x * y);
}

/** Two prints as one: their average weighed by their seconds of sound, length 1, and the seconds it stands for (at most PRINT_SECS_MAX). */
export function joined(a: Float32Array, aSecs: number, b: Float32Array, bSecs: number): { print: Float32Array; secs: number } {
  const wa = Math.min(aSecs, PRINT_SECS_MAX);
  const out = new Float32Array(a.length);
  let norm = 0;
  for (let i = 0; i < a.length; i += 1) {
    out[i] = a[i] * wa + (b[i] ?? 0) * bSecs;
    norm += out[i] * out[i];
  }
  const s = Math.sqrt(norm);
  if (s > 0) for (let i = 0; i < out.length; i += 1) out[i] /= s;
  return { print: out, secs: Math.min(wa + bSecs, PRINT_SECS_MAX) };
}

/** What a line's print says of it. */
export type Heard =
  | { kind: 'voice'; id: string; score: number; print: Float32Array; secs: number }   // a kept voice
  | { kind: 'new'; print: Float32Array; secs: number }                               // a voice not kept
  | { kind: 'short' }                                                                // too little sound to tell: someone
  | { kind: 'unsure' }                                                               // past a voice's bar, but not clearly closer to it than to another: someone
  | { kind: 'none' };                                                                // the embedder did not answer

/** A line's sound, without the silence around it, against the kept voices' prints. */
export async function byPrint(sound: Uint8Array, kept: Printed[], embed: Embed, set: (fn: () => void, ms: number) => unknown, clear: (h: unknown) => void): Promise<Heard> {
  const whole = trimmed(sound);
  const line = whole.subarray(Math.max(0, whole.length - EMBED_MAX_SECS * BYTES_PER_SEC) & ~1);
  const secs = line.length / BYTES_PER_SEC;
  if (secs < LINE_MIN_SECS) return { kind: 'short' };
  const print = await new Promise<Float32Array | null>((resolve) => {
    const h = set(() => resolve(null), EMBED_MS);
    embed(line).then((p) => { clear(h); resolve(p); }, () => { clear(h); resolve(null); });
  });
  if (print === null || print.length === 0) return { kind: 'none' };
  const scored = kept.map((k) => ({ id: k.id, score: cosine(print, k.print), bar: barFor(k.secs) })).sort((a, b) => b.score - a.score);
  const [best, next] = scored;
  if (best !== undefined && best.score >= best.bar && (next === undefined || best.score - next.score >= NAME_GAP)) return { kind: 'voice', id: best.id, score: best.score, print, secs };
  // Near a kept voice but not clearly it, or clearly not apart from another: someone, and no voice is made of it.
  if (best !== undefined && best.score >= best.bar) return { kind: 'unsure' };
  return { kind: 'new', print, secs };
}

/** The print of the embedder's answer: its numbers, scaled to length 1; null when it is not one. */
export function printOf(body: unknown): Float32Array | null {
  const p = (body as { print?: unknown } | null)?.print;
  if (!Array.isArray(p) || p.length < 16 || p.length > 1024 || !p.every((x) => typeof x === 'number' && Number.isFinite(x))) return null;
  const v = Float32Array.from(p as number[]);
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  if (n === 0) return null;
  for (let i = 0; i < v.length; i += 1) v[i] /= n;
  return v;
}
