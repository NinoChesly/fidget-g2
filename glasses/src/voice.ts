// The wearer's voice, taught by reading the ready text out loud, through the glasses' microphone (or the browser's). The text stands
// on the lens and on the phone, and its words brighten as he reads them: his sound goes to the session's speech to text marked as a
// reading, which judges, notes and writes nothing of it and only says how far along the text it has come. Once it has come to the
// end, the clip is his sound from his first voiced word to there; nothing of the text for ten seconds, or thirty seconds in all, and
// the try is missed. While he reads, what the microphone hears goes nowhere else: the ears get none of it.
// The clip is kept on the phone (the app's storage) and given to each session as it starts, which holds it in memory only to check
// whose voice a line is in. Where the phone's storage will not hold it, it is kept for as long as the app runs. Forgetting it empties
// the stored value and tells the session.

import { CLIP_MAX_BYTES, CLIP_MIN_BYTES, READ_WORDS, clipBytes, type ClientMessage, type ServerEvent } from '@fidget/shared';
import type { Clock } from './clock';
import { levelOf } from './meter';
import type { Card, Input } from './types';

/**
 * What the phone page shows. none: nothing taught; learning: he reads (read: the text's words read so far); kept: on the phone;
 * memory: kept until the app closes, as the phone would not store it; missed: the last try was not heard to the end.
 */
export interface VoiceView { state: 'none' | 'learning' | 'kept' | 'memory' | 'missed'; read: number }

export const KEY = 'fidget.voice';
// A forget the server was not told (no session was open): the next session is told he has no clip, once.
export const FORGET_KEY = 'fidget.voice.forget';
export const NOTHING_MS = 10_000;   // from the first frame, or the last word read, this long with nothing more of the text: missed
export const READING_MS = 30_000;   // a reading longer than this, from its first frame, is missed
export const DONE_MS = 2_500;       // the lens says it was heard this long, then is given back
export const MISSED_MS = 2_500;     // and that it was not
const CHUNK_BYTES = 3_200;          // the reading's sound goes to the session 100 ms at a time

export interface VoiceDeps {
  store: { get(key: string): Promise<string>; set(key: string, value: string): Promise<void> };
  clock: Clock;
  keeps: boolean;                          // false while a script plays: nothing is read or stored
  show: (view: VoiceView) => void;
  told: (pcm: string | null) => boolean;   // the session is given the clip, or told to forget it; false when no session took it
  send: (m: ClientMessage) => boolean;     // read on and off, to the session; false when no session takes it
  out: (pcm: Uint8Array) => void;          // the reading's sound, to the session, in the wearer's voice
  lens: (card: Card | null) => void;       // the reading's card on the lens; null gives the lens back
  mic: (on: boolean) => void;              // the reading wants the microphone, held or not
}

export interface Voice {
  start(): Promise<void>;                   // reads the kept clip
  // A reading begins: tries, how many before it is given up (each missed one says so, then the next begins by itself); tour: in
  // the tour, where a swipe skips. False when one is under way already, or no session can hear it.
  teach(o?: { tries?: number; tour?: boolean }): boolean;
  stop(): void;                             // the try ends with nothing kept; what was kept before stays; the lens is given back
  forget(): void;
  frame(pcm: Uint8Array): boolean;          // a frame from the microphone: true while he reads, and then nothing else hears it
  event(e: ServerEvent): boolean;           // true for the reading's own event (how far it has come), which only the reading uses
  input(i: Input): boolean;                 // a gesture on the reading's card: a swipe stops, a tap on a missed one tries once more
  reading(): boolean;                       // a reading is under way: a new session is told so
  clip(): string | null;                    // the clip, as base64, for a session's start
  // A new session's start, with no clip: true when a forget is owed, which the session then tells the server; it is paid.
  forgetOwed(): boolean;
  owed(): boolean;                          // a forget is owed
}

function base64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin);
}

/** A stored clip that can be given to a session; anything else is none. */
function storedClip(value: string): string | null {
  if (value === '' || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) return null;
  const bytes = clipBytes(value);
  return bytes >= CLIP_MIN_BYTES && bytes <= CLIP_MAX_BYTES ? value : null;
}

interface Try {
  tries: number;              // tries left after this one
  tour: boolean;
  read: number;               // the text's words read so far
  begun: boolean;             // a frame has come
  voiced: boolean;            // his first voiced word has come: the clip runs from it
  frames: Uint8Array[];       // the clip so far
  bytes: number;
  pending: Uint8Array[];      // sound not yet sent to the session
  pendingBytes: number;
  quiet: (() => void) | null;   // the ten seconds with nothing more of the text
  limit: (() => void) | null;   // the thirty seconds in all
}

export function createVoice(deps: VoiceDeps): Voice {
  let clip: string | null = null;
  let stored = false;
  let owing = false;                              // a forget the server was not told
  let now: Try | null = null;                     // the reading under way
  // The lens says how it went, for a moment; again: what a tap on a missed card does, once more at once.
  let outcome: { card: Card; cancel: () => void; again?: () => void } | null = null;

  function resting(): VoiceView {
    return { state: clip === null ? 'none' : stored ? 'kept' : 'memory', read: 0 };
  }

  /** The mark that a forget is owed, on the phone. */
  function owe(on: boolean): void {
    if (owing === on) return;
    owing = on;
    if (deps.keeps) void deps.store.set(FORGET_KEY, on ? '1' : '').catch(() => undefined);
  }

  async function keep(pcm: string): Promise<void> {
    clip = pcm;
    stored = false;
    deps.told(pcm);
    owe(false);   // the new clip goes to every session, which replaces whatever the server held
    if (deps.keeps) {
      try {
        await deps.store.set(KEY, pcm);
        stored = (await deps.store.get(KEY)) === pcm;
      } catch {
        stored = false;
      }
    }
    if (clip === pcm) deps.show(resting());
  }

  function card(t: Try): Card {
    return { k: 'reading', read: t.read, state: 'reading', ...(t.tour ? { skip: true as const } : {}) };
  }

  /** The reading ends on the session and on the microphone; what it gathered goes. */
  function end(t: Try): void {
    t.quiet?.();
    t.limit?.();
    t.quiet = t.limit = null;
    if (now === t) now = null;
    flush(t);
    deps.send({ t: 'read', on: false });
    deps.mic(false);
  }

  function flush(t: Try): void {
    if (t.pendingBytes === 0) return;
    const chunk = new Uint8Array(t.pendingBytes);
    let at = 0;
    for (const part of t.pending) {
      chunk.set(part, at);
      at += part.length;
    }
    t.pending = [];
    t.pendingBytes = 0;
    deps.out(chunk);
  }

  /** The lens says how it went for a moment, then is given back, or with `next` goes straight on to it. */
  function say(c: Card, ms: number, next?: () => void, again?: () => void): void {
    outcome?.cancel();
    deps.lens(c);
    const cancel = deps.clock.after(ms, () => {
      outcome = null;
      if (next !== undefined) next();
      else deps.lens(null);
    });
    outcome = { card: c, cancel, ...(again === undefined ? {} : { again }) };
  }

  function closeOutcome(): void {
    if (outcome === null) return;
    outcome.cancel();
    outcome = null;
    deps.lens(null);
  }

  function done(t: Try): void {
    end(t);
    if (t.bytes < CLIP_MIN_BYTES) return missed(t);
    const all = new Uint8Array(Math.min(t.bytes, CLIP_MAX_BYTES));
    let at = 0;
    for (const f of t.frames) {
      const part = f.subarray(0, all.length - at);
      all.set(part, at);
      at += part.length;
      if (at >= all.length) break;
    }
    void keep(base64(all));
    say({ k: 'reading', read: READ_WORDS.length, state: 'done' }, DONE_MS);
  }

  function missed(t: Try): void {
    end(t);
    const skip = t.tour ? { skip: true as const } : {};
    deps.show({ state: 'missed', read: 0 });
    if (t.tries > 0) {
      // One more try begins by itself once the lens has said so (or at once with a tap), the lens going straight back to the text.
      const next = () => { if (!begin(t.tries - 1, t.tour)) deps.lens(null); };
      say({ k: 'reading', read: 0, state: 'missed', again: true, ...skip }, MISSED_MS, next, next);
      return;
    }
    // The last try: in the tour it goes on by itself; from the phone a tap tries once more.
    if (t.tour) say({ k: 'reading', read: 0, state: 'missed', ...skip }, MISSED_MS);
    else say({ k: 'reading', read: 0, state: 'missed', again: true }, MISSED_MS, undefined, () => void begin(0, false));
  }

  /** Nothing more of the text for NOTHING_MS: missed. */
  function watch(t: Try): void {
    t.quiet?.();
    t.quiet = deps.clock.after(NOTHING_MS, () => { if (now === t) missed(t); });
  }

  function begin(tries: number, tour: boolean): boolean {
    if (now !== null) return false;
    outcome?.cancel();
    outcome = null;
    if (!deps.send({ t: 'read', on: true })) {
      deps.show({ state: 'missed', read: 0 });
      return false;
    }
    const t: Try = { tries, tour, read: 0, begun: false, voiced: false, frames: [], bytes: 0, pending: [], pendingBytes: 0, quiet: null, limit: null };
    now = t;
    deps.mic(true);
    deps.show({ state: 'learning', read: 0 });
    deps.lens(card(t));
    return true;
  }

  return {
    async start() {
      if (!deps.keeps) return deps.show(resting());
      if ((await deps.store.get(FORGET_KEY).catch(() => '')) === '1') owing = true;
      const value = storedClip(await deps.store.get(KEY).catch(() => ''));
      if (value !== null && clip === null) {
        clip = value;
        stored = true;
      }
      deps.show(resting());
    },

    teach(o = {}) {
      return begin(Math.max(0, (o.tries ?? 1) - 1), o.tour === true);
    },

    stop() {
      const t = now;
      if (t !== null) end(t);
      if (outcome !== null) closeOutcome();
      else if (t !== null) deps.lens(null);
      if (t !== null) deps.show(resting());
    },

    forget() {
      if (now !== null) end(now);
      closeOutcome();
      clip = null;
      stored = false;
      if (deps.keeps) void deps.store.set(KEY, '').catch(() => undefined);
      if (!deps.told(null)) owe(true);
      deps.show(resting());
    },

    frame(pcm) {
      const t = now;
      if (t === null) return false;
      if (!t.begun) {
        // The clock of the try runs from its first frame: in the browser the microphone may come on later than the reading.
        t.begun = true;
        watch(t);
        t.limit = deps.clock.after(READING_MS, () => { if (now === t) missed(t); });
      }
      const copy = pcm.slice();   // the host may reuse its buffer
      t.pending.push(copy);
      t.pendingBytes += copy.length;
      if (t.pendingBytes >= CHUNK_BYTES) flush(t);
      if (!t.voiced && levelOf(pcm) >= 2) t.voiced = true;
      if (t.voiced && t.bytes < CLIP_MAX_BYTES) {
        t.frames.push(copy);
        t.bytes += copy.length;
      }
      return true;
    },

    event(e) {
      if (e.t !== 'read') return false;
      const t = now;
      if (t === null || e.words <= t.read) return true;
      t.read = Math.min(e.words, READ_WORDS.length);
      if (t.read >= READ_WORDS.length) {
        done(t);
        return true;
      }
      // A word more: the ten seconds start again.
      watch(t);
      deps.show({ state: 'learning', read: t.read });
      deps.lens(card(t));
      return true;
    },

    input(i) {
      if (i.t !== 'tap' && i.t !== 'up' && i.t !== 'down') return false;
      if (now !== null) {
        if (i.t === 'tap') return true;
        this.stop();
        return true;
      }
      if (outcome === null || outcome.again === undefined) return false;
      if (i.t === 'tap') {
        const again = outcome.again;
        outcome.cancel();
        outcome = null;
        again();
      } else {
        closeOutcome();
      }
      return true;
    },

    reading: () => now !== null,
    clip: () => clip,
    forgetOwed() {
      if (!owing || clip !== null) return false;
      owe(false);
      return true;
    },
    owed: () => owing,
  };
}
