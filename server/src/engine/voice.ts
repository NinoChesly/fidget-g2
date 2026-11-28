// Fidget's own check of whose voice a line is in, beside the glasses' tag. While the wearer has taught his voice on the phone, the
// session holds his clip and the last ten seconds of sound in each voice, in memory only: never logged, never stored, let go when
// he forgets his voice and when the session closes. A line's sound goes to the speech service once more, after the clip and half a
// second of silence, with speakers told apart; the share of the line's words on the clip's speaker says whether it sounds like him.
// It only ever decides when the lens asks "Was that you?": a similar voice passes it, and an answer that does not come counts as none.

import { refusedStatus } from '../rest';
import type { Voice } from './talk';

/** Whether a line sounds like the wearer's clip. */
export type Sounds = 'like' | 'unlike';

export const SHARE_BAR = 0.6;          // this share of the line's words on the clip's speaker, or more, sounds like him
export const CHECK_MS = 5_000;         // the speech service's answer later than this is none
const BYTES_PER_SEC = 32_000;          // 16 kHz, 16-bit mono
const RING_MS = 10_000;                // the sound kept in each voice
export const LINE_MAX_BYTES = 6 * BYTES_PER_SEC;   // a line is at most its last six seconds
const LEAD_MS = 250;                   // a line starts this long before the line before it in its voice ended: its first word may come early
const GAP_SECS = 0.5;                  // the silence between the clip and the line
const TAIL_SECS = 0.2;                 // and after the line, so its last word is not cut
const ENDPOINT = 'https://api.elevenlabs.io/v1/speech-to-text';

interface Word { type?: unknown; start?: unknown; end?: unknown; speaker_id?: unknown }

function spoken(x: unknown): x is Word & { start: number; end: number } {
  if (typeof x !== 'object' || x === null) return false;
  const w = x as Word;
  return w.type === 'word' && typeof w.start === 'number' && typeof w.end === 'number' && Number.isFinite(w.start) && Number.isFinite(w.end);
}

/**
 * Reads the speech service's words for the clip, its silence and a line: the clip's speaker is the one most of the clip's words are
 * on, and the line sounds like him when SHARE_BAR of its words or more are on that speaker. A word is the clip's or the line's by its
 * middle, split in the middle of the silence. Nothing to read (no words of the clip or the line, or no speakers) is no answer.
 */
export function soundsLike(words: unknown, clipSecs: number): Sounds | null {
  if (!Array.isArray(words)) return null;
  const split = clipSecs + GAP_SECS / 2;
  const mid = (w: { start: number; end: number }) => (w.start + w.end) / 2;
  const all = words.filter(spoken);
  const counts = new Map<string, number>();
  for (const w of all) if (mid(w) < split && typeof w.speaker_id === 'string') counts.set(w.speaker_id, (counts.get(w.speaker_id) ?? 0) + 1);
  let his: string | null = null;
  for (const [id, n] of counts) if (his === null || n > counts.get(his)!) his = id;
  const line = all.filter((w) => mid(w) >= split);
  if (his === null || line.length === 0 || line.every((w) => typeof w.speaker_id !== 'string')) return null;
  const share = line.filter((w) => w.speaker_id === his).length / line.length;
  return share >= SHARE_BAR ? 'like' : 'unlike';
}

export interface VoiceDeps {
  fetch: typeof fetch;
  key: string;
  now: () => number;
  set: (fn: () => void, ms: number) => unknown;
  clear: (h: unknown) => void;
  refused?: (status: number) => void;   // the speech service refused the key or the balance
}

export class VoiceCheck {
  private clip: Uint8Array | null = null;
  private keeping = false;             // the voices he knows are on: another voice's sound is kept as when a voice is taught
  private readonly rings: Record<Voice, { at: number; pcm: Uint8Array }[]> = { self: [], other: [] };
  private readonly from: Record<Voice, number> = { self: -Infinity, other: -Infinity };   // where the next line in each voice starts

  constructor(private readonly deps: VoiceDeps) {}

  /** A voice is taught: the session holds its clip. */
  get taught(): boolean {
    return this.clip !== null;
  }

  /** The wearer's clip, while one is taught. */
  get wearer(): Uint8Array | null {
    return this.clip;
  }

  /** Whether another voice's sound is kept for the voices he knows, beside any clip; off, what was kept for them goes. */
  keep(on: boolean): void {
    if (this.keeping === on) return;
    this.keeping = on;
    if (!on && this.clip === null) {
      this.rings.other = [];
      this.from.other = -Infinity;
    }
  }

  /** Whether sound in this voice is kept: always while a voice is taught; another voice's while the voices he knows are on. */
  private keeps(who: Voice): boolean {
    return this.clip !== null || (who === 'other' && this.keeping);
  }

  /** Holds the wearer's clip, or with null forgets it and every sound kept. */
  teach(pcm: Uint8Array | null): void {
    this.clip = pcm;
    this.rings.self = [];
    this.rings.other = [];
    this.from.self = -Infinity;
    this.from.other = -Infinity;
  }

  /** A chunk of sound in this voice, kept for ten seconds while a voice is taught (or, another voice's, while voices are known); nothing is kept otherwise. */
  heard(who: Voice, pcm: Uint8Array): void {
    if (!this.keeps(who) || pcm.length === 0) return;
    const now = this.deps.now();
    const ring = this.rings[who];
    ring.push({ at: now, pcm });
    while (ring.length > 0 && ring[0].at < now - RING_MS) ring.shift();
  }

  /** The bytes of the clip, sent with every check. */
  get clipBytes(): number {
    return this.clip?.length ?? 0;
  }

  /** The bytes of sound kept in this voice. */
  held(who: Voice): number {
    return this.rings[who].reduce((n, c) => n + c.pcm.length, 0);
  }

  /**
   * The sound of the line that just ended in this voice: what came since the line before it ended (a quarter of a second earlier),
   * at most its last six seconds. The next line in this voice starts here. null when nothing is kept in this voice or nothing came.
   */
  cut(who: Voice): Uint8Array | null {
    if (!this.keeps(who)) return null;
    const now = this.deps.now();
    const since = this.from[who] - LEAD_MS;
    this.from[who] = now;
    const parts = this.rings[who].filter((c) => c.at > since).map((c) => c.pcm);
    const bytes = parts.reduce((n, p) => n + p.length, 0);
    if (bytes === 0) return null;
    const all = new Uint8Array(bytes);
    let at = 0;
    for (const p of parts) {
      all.set(p, at);
      at += p.length;
    }
    // Whole samples from the end.
    const keep = Math.min(bytes, LINE_MAX_BYTES) & ~1;
    return all.subarray(bytes - keep);
  }

  /** Whether the line sounds like the wearer's clip; null when no voice is taught, or no answer came within CHECK_MS. */
  async check(line: Uint8Array): Promise<Sounds | null> {
    const clip = this.clip;
    if (clip === null || line.length === 0) return null;
    const gap = Math.round(GAP_SECS * BYTES_PER_SEC);
    const tail = Math.round(TAIL_SECS * BYTES_PER_SEC);
    const file = new Uint8Array(clip.length + gap + line.length + tail);
    file.set(clip, 0);
    file.set(line, clip.length + gap);
    const form = new FormData();
    form.append('model_id', 'scribe_v3');
    form.append('diarize', 'true');
    form.append('timestamps_granularity', 'word');
    form.append('file_format', 'pcm_s16le_16');
    form.append('tag_audio_events', 'false');
    form.append('file', new Blob([file], { type: 'application/octet-stream' }), 'line.pcm');
    const ctrl = new AbortController();
    const limit = this.deps.set(() => ctrl.abort(), CHECK_MS);
    try {
      const res = await this.deps.fetch(ENDPOINT, { method: 'POST', headers: { 'xi-api-key': this.deps.key }, body: form, signal: ctrl.signal });
      if (!res.ok) {
        if (refusedStatus(res.status)) this.deps.refused?.(res.status);
        return null;
      }
      const body = (await res.json()) as { words?: unknown };
      return soundsLike(body.words, clip.length / BYTES_PER_SEC);
    } catch {
      return null;
    } finally {
      this.deps.clear(limit);
    }
  }
}
