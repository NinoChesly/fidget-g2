// Whose voice a line in another voice is, by its print: the speaker embedding of the line's sound (3D-Speaker's ERes2Net, 192
// numbers, from Fidget's embedder) against the print of each voice the wearer's memory keeps, by cosine. Nothing of a line's sound is
// kept. Runs beside everything else, never on the lens's path; nothing of it is logged.
//
// Two questions, two bars (tell):
// - Within one conversation, among the voices heard in it (present), a line joins the nearest of them when it is JOIN_BAR close and
//   JOIN_GAP clearer of the next voice: a handful of voices, all present, so a short first line (a 1.5 s "Hi, I'm Leo.") gathers the
//   next lines of that voice, and its print grows from them.
// - Across days, a line is a kept voice only on good evidence: a second of sound or more, a print of PRINT_MIN_SECS of sound or more
//   (a thinner one names nobody yet, and keeps growing while its voice talks), that voice's bar reached (barFor), and NAME_GAP clearer
//   of the next voice.
// In any doubt, and whenever the embedder does not answer, the line is someone's. A voice's print is the average of the prints of its
// lines, each weighed by its seconds of sound; when one voice of the conversation grows, another unnamed one it now matches at FOLD_BAR
// is taken into it (a voice that was split in two).
//
// The numbers, measured on 28 November on ten stock voices (five women, five men, with two groups of lookalikes), every line of 1 s or
// more against every set of four known voices (docs/measured.md has the tables):
// - a stranger's line scores 0.14 against a print on average (spread 0.12), the same voice 0.66;
// - the closest strangers are lookalikes, and a print of more sound draws them closer: up to 0.51 against 4 s, 0.55 and more against
//   5.7 s, 0.60 against 10 s; so the bar rises with the print, 0.55 under 4.5 s, 0.60 under 7 s, 0.62 from there, and no stranger was
//   named in 9,576 trials of any first print; from a 4 s introduction 94.3 % of a known voice's later lines were named right, from a
//   1.5 s introduction and that voice's next two lines 92.1 %;
// - the right voice stood at least 0.07 clear of the next one; asking 0.10 cost 0.4 of a point;
// - tables of three or four people, each starting with a 1.5 s introduction then saying five lines: joining at 0.40 and 0.10 put 72 %
//   of a person's lines in their own voice (76 % with a lookalike pair at the table) and none in another person's, and the next day
//   named 63 % (61 %) of their lines right, with no wrong name and no stranger named.

export const NAME_BAR = 0.55;          // across days, a line this close to a print of under 4.5 s of sound, or closer, is that voice
export const NAME_GAP = 0.1;           // and it must be this much closer to that voice than to the next one
export const PRINT_MIN_SECS = 3;       // a print of less sound than this names nobody across days
export const JOIN_BAR = 0.4;           // within a conversation, a line this close to a voice heard in it joins that voice
export const JOIN_GAP = 0.1;           // when it is this much closer to it than to the next voice
export const FOLD_BAR = 0.6;           // two voices of one conversation this close are one voice
export const GROW_BAR = 0.6;           // across days, a line this close, or closer, also joins that voice's print
export const LINE_MIN_SECS = 1;        // a line with less sound than this is too short to tell
export const PRINT_SECS_MAX = 12;      // the most seconds of sound one print stands for: past it, a new line still moves it
// The wearer's own print, from the voice he taught (about 7.5 s of him reading) and grown from his lines. Measured on ten stock voices
// reading the phone page's text: his own lines of 1.5 s or more scored 0.51 to 0.92 against it (median 0.72), other voices' 0.13 on
// average and 0.53 at most (a lookalike). Below NOT_HIM_BAR none of his own lines fell, and 87 % of other voices' lines did (a
// lookalike of his only 57 in 120: those stay his, the safe side); none reached his own bar (barFor of his print).
export const NOT_HIM_BAR = 0.3;        // a line counted as his this far under his print is clearly someone else's, for learning only
export const NOT_HIM_LINE_SECS = 1.5;  // when the line has this much sound or more
export const NOT_HIM_PRINT_SECS = 6;   // and his print this much

/** The bar a line must reach across days against a print of this many seconds of sound: 0.55 under 4.5 s, 0.6 under 7 s, 0.62 from there. */
export function barFor(secs: number): number {
  return secs < 4.5 ? NAME_BAR : secs < 7 ? 0.6 : 0.62;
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
  | { kind: 'voice'; id: string; score: number; print: Float32Array; secs: number; joins: boolean }   // a kept voice; joins: its print takes the line's
  | { kind: 'new'; print: Float32Array; secs: number }                               // a voice not kept
  | { kind: 'short' }                                                                // too little sound to tell: someone
  | { kind: 'unsure' }                                                               // near a voice, but not clearly it: someone
  | { kind: 'none' };                                                                // the embedder did not answer

/** Whose voice a line's print is, among the kept voices; present: the ids of the voices heard in this conversation. */
export function tell(print: Float32Array, secs: number, kept: Printed[], present: ReadonlySet<string>): Heard {
  const scored = kept.map((k) => ({ k, score: cosine(print, k.print) })).sort((a, b) => b.score - a.score);
  const gap = (id: string, score: number) => score - (scored.find((x) => x.k.id !== id)?.score ?? -1);
  // Within the conversation: the nearest voice heard in it, when the line is close to it and clearer of every other voice.
  const here = scored.find((x) => present.has(x.k.id));
  if (here !== undefined && here.score >= JOIN_BAR && gap(here.k.id, here.score) >= JOIN_GAP) {
    return { kind: 'voice', id: here.k.id, score: here.score, print, secs, joins: true };
  }
  // Across days: the nearest voice, on good evidence only.
  const best = scored[0];
  if (best === undefined) return { kind: 'new', print, secs };
  const bar = barFor(best.k.secs);
  if (best.score >= bar && best.k.secs >= PRINT_MIN_SECS && gap(best.k.id, best.score) >= NAME_GAP) {
    return { kind: 'voice', id: best.k.id, score: best.score, print, secs, joins: best.score >= GROW_BAR };
  }
  // Near a voice but not clearly it (a thin print, or another voice as near): someone, and no voice is made of it.
  if (best.score >= Math.min(bar, JOIN_BAR + JOIN_GAP)) return { kind: 'unsure' };
  return { kind: 'new', print, secs };
}

/** A line in another voice that reaches the wearer's own bar against his print: it is his, the voice tag was wrong. */
export function isWearer(print: Float32Array, wearer: Printed): boolean {
  return cosine(print, wearer.print) >= barFor(wearer.secs);
}

/** A line counted as his that is clearly not his voice: far under his print, with enough sound, against a print of enough sound. */
export function notWearer(print: Float32Array, secs: number, wearer: Printed): boolean {
  return secs >= NOT_HIM_LINE_SECS && wearer.secs >= NOT_HIM_PRINT_SECS && cosine(print, wearer.print) < NOT_HIM_BAR;
}

/** The voices of the conversation one voice now takes in: the others it matches at FOLD_BAR or closer. */
export function foldsInto(voice: Printed, others: Printed[]): Printed[] {
  return others.filter((o) => o.id !== voice.id && cosine(voice.print, o.print) >= FOLD_BAR);
}

/** A line's print, or why it has none: too little sound, or no answer from the embedder. */
export type LinePrint = { kind: 'print'; print: Float32Array; secs: number } | { kind: 'short' } | { kind: 'none' };

/** The print of a line's sound, without the silence around it and at most its last ten seconds, from the embedder in its time. */
export async function linePrint(sound: Uint8Array, embed: Embed, set: (fn: () => void, ms: number) => unknown, clear: (h: unknown) => void): Promise<LinePrint> {
  const whole = trimmed(sound);
  const line = whole.subarray(Math.max(0, whole.length - EMBED_MAX_SECS * BYTES_PER_SEC) & ~1);
  const secs = line.length / BYTES_PER_SEC;
  if (secs < LINE_MIN_SECS) return { kind: 'short' };
  const print = await new Promise<Float32Array | null>((resolve) => {
    const h = set(() => resolve(null), EMBED_MS);
    embed(line).then((p) => { clear(h); resolve(p); }, () => { clear(h); resolve(null); });
  });
  return print === null || print.length === 0 ? { kind: 'none' } : { kind: 'print', print, secs };
}

/** A line's print, and whose voice that is among the kept voices. */
export async function byPrint(sound: Uint8Array, kept: Printed[], present: ReadonlySet<string>, embed: Embed, set: (fn: () => void, ms: number) => unknown, clear: (h: unknown) => void): Promise<Heard> {
  const p = await linePrint(sound, embed, set, clear);
  return p.kind === 'print' ? tell(p.print, p.secs, kept, present) : p;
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
