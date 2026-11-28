// Whose voice a line in another voice is, among the voices the wearer's memory keeps. The speech service tells speakers apart in one
// recording but names none, so a line is matched against one kept voice at a time: that voice's clip, the wearer's own clip when he
// taught it, the other kept voices it is heard against, and six stock voices, each followed by half a second of silence, then the
// line. The line is that voice when every one of its words falls on the speaker of that voice's clip, and that speaker is no other
// clip's. Each kept voice is heard twice, its clips in two orders, and a voice is named only when both say yes and no other kept voice
// does: in any doubt, nobody. docs/measured.md has how often that names a voice right, and how often wrong. Runs beside everything
// else, never on the lens's path; nothing of it is logged.

import { refusedStatus } from '../rest';
import { COHORT } from './cohort';

export const SHARE_BAR = 1;                 // the share of the line's words that must be on the clip's speaker: all of them
export const MATCH_MS = 8_000;              // a call answered later than this is no answer
export const CANDIDATES_MAX = 4;            // the kept voices one line is heard against, the latest heard first
export const LINE_MIN_BYTES = 0.8 * 32_000; // a line shorter than this is too short to tell
const BYTES_PER_SEC = 32_000;
const GAP_SECS = 0.5;
const TAIL_SECS = 0.2;
const EDGE_SECS = 0.25;                     // a word this close to a clip's ends still counts as the clip's
const ENDPOINT = 'https://api.elevenlabs.io/v1/speech-to-text';
const FRAME_BYTES = 640;                    // 20 ms
const VOICED = 0.06;                        // a frame is voiced at this share of the loudest frame's level, or more
const KEEP_BEFORE_BYTES = 5 * FRAME_BYTES;  // sound kept before the first voiced frame
const KEEP_AFTER_BYTES = 8 * FRAME_BYTES;   // and after the last

/**
 * The sound without the silence before and after it: a cut line or clip carries the pause around it, and a second of silence after
 * a line was measured to keep the speech service from putting it on its own voice at all. Nothing voiced is cut.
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

/** A kept voice to match a line against: its id and its clip. */
export interface Candidate { id: string; clip: Uint8Array }

export interface PrintDeps {
  fetch: typeof fetch;
  key: string;
  set: (fn: () => void, ms: number) => unknown;
  clear: (h: unknown) => void;
  refused?: (status: number) => void;
  heard?: (bytes: number) => void;   // the sound sent with each call, for the sample inbox's meter
}

let stock: Uint8Array[] | null = null;
function cohort(): Uint8Array[] {
  stock ??= COHORT.map((b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
  return stock;
}

type Clip = { role: 'them' | 'other'; pcm: Uint8Array };

/** One recording: each clip and half a second of silence, then the line and a fifth of a second; where each clip and the line start. */
export function layout(clips: Clip[], line: Uint8Array): { file: Uint8Array; spans: { role: Clip['role']; from: number; to: number }[]; lineFrom: number } {
  const gap = Math.round(GAP_SECS * BYTES_PER_SEC) & ~1;
  const tail = Math.round(TAIL_SECS * BYTES_PER_SEC) & ~1;
  const size = clips.reduce((n, c) => n + (c.pcm.length & ~1) + gap, 0) + (line.length & ~1) + tail;
  const file = new Uint8Array(size);
  const spans: { role: Clip['role']; from: number; to: number }[] = [];
  let at = 0;
  for (const c of clips) {
    const pcm = c.pcm.subarray(0, c.pcm.length & ~1);
    file.set(pcm, at);
    spans.push({ role: c.role, from: at / BYTES_PER_SEC, to: (at + pcm.length) / BYTES_PER_SEC });
    at += pcm.length + gap;
  }
  file.set(line.subarray(0, line.length & ~1), at);
  return { file, spans, lineFrom: at / BYTES_PER_SEC };
}

interface Word { type?: unknown; start?: unknown; end?: unknown; speaker_id?: unknown }

/**
 * Reads one answer: true when the line is the voice whose clip has role 'them', false when it is not, null when there is nothing to
 * read (no words of the line, no speakers). Each clip's speaker is the one most of its words are on; the line's is the one most of
 * its words are on, when SHARE_BAR of them are (all); it is that voice only when that speaker is that clip's and no other clip's.
 */
export function isThem(words: unknown, spans: { role: Clip['role']; from: number; to: number }[], lineFrom: number): boolean | null {
  if (!Array.isArray(words)) return null;
  const all = (words as Word[]).flatMap((w) => {
    if (w?.type !== 'word' || typeof w.start !== 'number' || typeof w.end !== 'number') return [];
    return [{ mid: (w.start + w.end) / 2, id: typeof w.speaker_id === 'string' ? w.speaker_id : null }];
  });
  const most = (ws: { id: string | null }[]): { id: string; n: number } | null => {
    const counts = new Map<string, number>();
    for (const w of ws) if (w.id !== null) counts.set(w.id, (counts.get(w.id) ?? 0) + 1);
    let best: { id: string; n: number } | null = null;
    for (const [id, n] of counts) if (best === null || n > best.n) best = { id, n };
    return best;
  };
  const ids = spans.map((s) => most(all.filter((w) => w.mid >= s.from - EDGE_SECS && w.mid < s.to + EDGE_SECS))?.id ?? null);
  const line = all.filter((w) => w.mid >= lineFrom - EDGE_SECS);
  const top = most(line);
  if (line.length === 0 || top === null) return null;
  if (top.n / line.length < SHARE_BAR) return false;
  const holders = spans.filter((_, i) => ids[i] === top.id);
  return holders.length === 1 && holders[0].role === 'them';
}

/**
 * The two orders a kept voice is heard in: first, then among the others (the wearer's clip, the other kept voices this line is
 * heard against, and the stock voices).
 */
function orders(them: Uint8Array, also: Uint8Array[]): Clip[][] {
  const others: Clip[] = [...also, ...cohort()].map((pcm) => ({ role: 'other' as const, pcm }));
  const mine: Clip = { role: 'them', pcm: them };
  const middle = Math.ceil(others.length / 2);
  return [[mine, ...others], [...others.slice(middle).reverse(), mine, ...others.slice(0, middle).reverse()]];
}

async function ask(deps: PrintDeps, clips: Clip[], line: Uint8Array): Promise<boolean | null> {
  const { file, spans, lineFrom } = layout(clips, line);
  const form = new FormData();
  form.append('model_id', 'scribe_v3');
  form.append('diarize', 'true');
  form.append('timestamps_granularity', 'word');
  form.append('file_format', 'pcm_s16le_16');
  form.append('tag_audio_events', 'false');
  form.append('file', new Blob([file as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }), 'line.pcm');
  deps.heard?.(file.length);
  const ctrl = new AbortController();
  const limit = deps.set(() => ctrl.abort(), MATCH_MS);
  try {
    const res = await deps.fetch(ENDPOINT, { method: 'POST', headers: { 'xi-api-key': deps.key }, body: form, signal: ctrl.signal });
    if (!res.ok) {
      if (refusedStatus(res.status)) deps.refused?.(res.status);
      return null;
    }
    const body = (await res.json()) as { words?: unknown };
    return isThem(body.words, spans, lineFrom);
  } catch {
    return null;
  } finally {
    deps.clear(limit);
  }
}

/**
 * Whose voice the line is: the id of the one kept voice both orders say it is; null when every kept voice was heard and none is it
 * (a voice not kept); undefined when the line is too short to tell, an answer did not come, or more than one kept voice says yes, so
 * nothing can be said of it.
 */
export async function whoseVoice(sound: Uint8Array, candidates: Candidate[], wearer: Uint8Array | null, deps: PrintDeps): Promise<string | null | undefined> {
  const line = trimmed(sound);
  if (line.length < LINE_MIN_BYTES) return undefined;
  const kept = candidates.slice(0, CANDIDATES_MAX).map((c) => ({ id: c.id, clip: trimmed(c.clip) }));
  const heard = await Promise.all(kept.map(async (c) => {
    const also = [...(wearer === null ? [] : [trimmed(wearer)]), ...kept.filter((k) => k !== c).map((k) => k.clip)];
    const [a, b] = await Promise.all(orders(c.clip, also).map((clips) => ask(deps, clips, line)));
    return { id: c.id, yes: a === true && b === true, unknown: a === null || b === null };
  }));
  const yes = heard.filter((h) => h.yes);
  if (yes.length === 1) return yes[0].id;
  if (yes.length > 1) return undefined;
  return heard.some((h) => h.unknown) ? undefined : null;
}
