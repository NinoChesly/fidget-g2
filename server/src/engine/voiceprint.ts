// Whose voice a line in another voice is, by its print: the speaker embedding of the line's sound (3D-Speaker's ERes2Net, 192
// numbers, from Fidget's embedder) against the print of each voice the wearer's memory keeps, by cosine. A line is a kept voice
// when its print is that voice's bar close to it or closer (barFor: a print of more sound draws voices that only sound alike closer
// too, so its bar is higher), and closest to it; a line under LINE_MIN_SECS of sound is nobody's, and so, in any doubt, is every
// line. A voice's print is the average of the prints of the lines it was surely known by, each weighed by its seconds of sound. docs/measured.md has how often that names a voice right, and how often
// wrong. Runs beside everything else, never on the lens's path; nothing of it is logged.

import { trimmed } from './prints';

export const NAME_BAR = 0.55;          // a line this close to a print of under 6 s of sound, or closer, is that voice
export const GROW_BAR = 0.6;           // a line this close, or closer, also joins that voice's print
export const LINE_MIN_SECS = 1;        // a line with less sound than this is too short to tell
export const PRINT_SECS_MAX = 12;      // the most seconds of sound one print stands for: past it, a new line still moves it

/** The bar a line must reach against a print of this many seconds of sound: 0.55 under 6 s, 0.6 under 9 s, 0.62 from there. */
export function barFor(secs: number): number {
  return secs < 6 ? NAME_BAR : secs < 9 ? 0.6 : 0.62;
}
export const EMBED_MS = 8_000;         // the embedder's answer later than this is none
const BYTES_PER_SEC = 32_000;

/** Turns sound (16 kHz 16-bit mono PCM) into its print, length 1; null when the embedder did not answer. */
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
  | { kind: 'none' };                                                                // the embedder did not answer

/** A line's sound, without the silence around it, against the kept voices' prints. */
export async function byPrint(sound: Uint8Array, kept: Printed[], embed: Embed, set: (fn: () => void, ms: number) => unknown, clear: (h: unknown) => void): Promise<Heard> {
  const line = trimmed(sound);
  const secs = line.length / BYTES_PER_SEC;
  if (secs < LINE_MIN_SECS) return { kind: 'short' };
  const print = await new Promise<Float32Array | null>((resolve) => {
    const h = set(() => resolve(null), EMBED_MS);
    embed(line).then((p) => { clear(h); resolve(p); }, () => { clear(h); resolve(null); });
  });
  if (print === null || print.length === 0) return { kind: 'none' };
  let best: { id: string; score: number; bar: number } | null = null;
  for (const k of kept) {
    const score = cosine(print, k.print);
    if (best === null || score > best.score) best = { id: k.id, score, bar: barFor(k.secs) };
  }
  if (best !== null && best.score >= best.bar) return { kind: 'voice', id: best.id, score: best.score, print, secs };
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
