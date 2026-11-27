// The wearer's voice, taught on the phone page: about eight seconds of him reading out loud, through the glasses' microphone (or the
// browser's), from his first voiced sound on. While he reads, what the microphone hears goes nowhere else: the ears get none of it.
// The clip is kept on the phone (the app's storage) and given to each session as it starts, which holds it in memory only to check
// whose voice a line is in. Where the phone's storage will not hold it, it is kept for as long as the app runs. Forgetting it empties
// the stored value and tells the session.

import { CLIP_MAX_BYTES, CLIP_MIN_BYTES, clipBytes } from '@fidget/shared';
import type { Clock } from './clock';
import { levelOf } from './meter';

/**
 * What the phone page shows. none: nothing taught; learning: he reads (heard: ms of his reading so far, 0 until he begins); kept: on
 * the phone; memory: kept until the app closes, as the phone would not store it; quiet: the last try heard too little.
 */
export interface VoiceView { state: 'none' | 'learning' | 'kept' | 'memory' | 'quiet'; heard: number }

export const KEY = 'fidget.voice';
export const CLIP_BYTES = 8 * 32_000;   // eight seconds of 16 kHz 16-bit mono
export const START_WAIT_MS = 6_000;     // with no voiced sound this long after the tap, the try ends
const VOICED_MIN_BYTES = 3 * 32_000;    // a clip with less voiced sound than this is too little to go by

export interface VoiceDeps {
  store: { get(key: string): Promise<string>; set(key: string, value: string): Promise<void> };
  clock: Clock;
  keeps: boolean;                          // false while a script plays: nothing is read or stored
  show: (view: VoiceView) => void;
  told: (pcm: string | null) => void;      // the session is given the clip, or told to forget it
}

export interface Voice {
  start(): Promise<void>;                   // reads the kept clip
  teach(): void;
  stop(): void;                             // the try ends with nothing kept; what was kept before stays
  forget(): void;
  frame(pcm: Uint8Array): boolean;          // a frame from the microphone: true while he reads, and then nothing else hears it
  clip(): string | null;                    // the clip, as base64, for a session's start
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

export function createVoice(deps: VoiceDeps): Voice {
  let clip: string | null = null;
  let stored = false;
  let learning: { frames: Uint8Array[]; bytes: number; voiced: number; begun: boolean; cancel: (() => void) | null } | null = null;
  let last: VoiceView = { state: 'none', heard: 0 };

  function show(view: VoiceView): void {
    last = view;
    deps.show(view);
  }

  function resting(): VoiceView {
    return { state: clip === null ? 'none' : stored ? 'kept' : 'memory', heard: 0 };
  }

  async function keep(pcm: string): Promise<void> {
    clip = pcm;
    stored = false;
    deps.told(pcm);
    if (deps.keeps) {
      try {
        await deps.store.set(KEY, pcm);
        stored = (await deps.store.get(KEY)) === pcm;
      } catch {
        stored = false;
      }
    }
    if (clip === pcm) show(resting());
  }

  function finish(): void {
    const l = learning;
    if (l === null) return;
    learning = null;
    l.cancel?.();
    if (l.voiced < VOICED_MIN_BYTES) return show({ state: 'quiet', heard: 0 });
    const all = new Uint8Array(Math.min(l.bytes, CLIP_BYTES));
    let at = 0;
    for (const f of l.frames) {
      const part = f.subarray(0, all.length - at);
      all.set(part, at);
      at += part.length;
      if (at >= all.length) break;
    }
    void keep(base64(all));
  }

  return {
    async start() {
      if (!deps.keeps) return show(resting());
      const value = storedClip(await deps.store.get(KEY).catch(() => ''));
      if (value !== null && clip === null) {
        clip = value;
        stored = true;
      }
      show(resting());
    },

    teach() {
      if (learning !== null) return;
      learning = { frames: [], bytes: 0, voiced: 0, begun: false, cancel: null };
      const mine = learning;
      mine.cancel = deps.clock.after(START_WAIT_MS, () => {
        if (learning !== mine || mine.begun) return;
        learning = null;
        show({ state: 'quiet', heard: 0 });
      });
      show({ state: 'learning', heard: 0 });
    },

    stop() {
      if (learning === null) return;
      learning.cancel?.();
      learning = null;
      show(resting());
    },

    forget() {
      learning?.cancel?.();
      learning = null;
      clip = null;
      stored = false;
      if (deps.keeps) void deps.store.set(KEY, '').catch(() => undefined);
      deps.told(null);
      show(resting());
    },

    frame(pcm) {
      const l = learning;
      if (l === null) return false;
      const voiced = levelOf(pcm) >= 2;
      if (!l.begun && !voiced) return true;
      if (!l.begun) {
        l.begun = true;
        l.cancel?.();
        l.cancel = null;
      }
      const copy = pcm.slice();   // the host may reuse its buffer
      l.frames.push(copy);
      l.bytes += copy.length;
      if (voiced) l.voiced += copy.length;
      const heard = Math.floor(Math.min(l.bytes, CLIP_BYTES) / 32);
      if (Math.floor(heard / 1000) !== Math.floor(last.heard / 1000)) show({ state: 'learning', heard });
      else last = { state: 'learning', heard };
      if (l.bytes >= CLIP_BYTES) finish();
      return true;
    },

    clip: () => clip,
  };
}
