// A stand-in for Even's bridge in a plain browser. What the glasses would be sent is drawn on a copy of the lens on the
// page; what the app keeps on the phone goes to the browser's localStorage; gestures and the microphone's frames come from
// the page, and so does the foreground (the page shown or hidden). As in Even's simulator, nothing reports wearing (the app
// counts the glasses as worn), frames carry no voice tag, and the microphone is always granted: the browser's own is the
// visitor's to turn on.

import type { Mirror } from '../mirror';
import type { Bridge, Input } from '../types';

/** The part of the browser's storage the stand-in uses. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export interface WebBridge extends Bridge {
  input(input: Input): void;      // a gesture from the page, as the glasses would report it
  audio(pcm: Uint8Array): void;   // a frame from the browser's microphone, with no voice tag
}

/** The browser's localStorage, or null where reading it throws (a private window, blocked site data). */
export function browserStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

// wrote: told each text the lens is sent, by its box's name, for a page that follows what the lens says
export function webBridge(deps: { mirror: Pick<Mirror, 'page' | 'text' | 'picture'>; storage: StorageLike | null; wrote?: (name: string, text: string) => void }): WebBridge {
  const inputs: ((input: Input) => void)[] = [];
  const audio: ((pcm: Uint8Array, role: 'self' | 'other' | 'unknown') => void)[] = [];
  // Where the browser refuses its storage, what is kept lasts as long as the page.
  const memory = new Map<string, string>();

  return {
    async page(page) {
      deps.mirror.page(page);
      for (const box of page.texts) deps.wrote?.(box.name, box.text);
    },
    async text(id, name, text, level) {
      deps.mirror.text(id, text, level);
      deps.wrote?.(name, text);
    },
    async picture(id, _name, png) {
      deps.mirror.picture(id, png);
    },
    mic: async () => true,
    async get(key) {
      try {
        const value = deps.storage?.getItem(key);
        if (typeof value === 'string') return value;
      } catch {
        // falls back on what this page kept
      }
      return memory.get(key) ?? '';
    },
    async set(key, value) {
      memory.set(key, value);
      try {
        deps.storage?.setItem(key, value);
      } catch {
        // full or refused: the page keeps it
      }
    },
    exit: async () => undefined,
    onInput(fn) {
      inputs.push(fn);
    },
    onAudio(fn) {
      audio.push(fn);
    },
    input(value) {
      for (const fn of inputs) fn(value);
    },
    audio(pcm) {
      for (const fn of audio) fn(pcm, 'unknown');
    },
  };
}
