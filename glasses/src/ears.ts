// The ears: they decide when the glasses' microphone is on, and pass on only the wearer's
// voice. Anyone else's voice is replaced by silence of the same length before it leaves the
// phone, and frames are gathered into chunks so the socket carries a few writes a second.

import type { Clock } from './clock';

export interface Hearing {
  listen: 'always' | 'hold';
  held: boolean;
  record: boolean;   // off the record
  front: boolean;
  worn: boolean;
  ready: boolean;
}

export const CHUNK_BYTES = 3200;     // 100 ms
export const CHUNK_MS = 150;
export const HOLD_TAIL_MS = 600;

type Role = 'self' | 'other' | 'unknown';

export function createEars(deps: {
  mic: (on: boolean) => Promise<boolean>;
  out: (pcm: Uint8Array) => void;
  clock: Clock;
  onMic: (ok: boolean) => void;
}): { frame(pcm: Uint8Array, role: Role): void; want(state: Hearing): void } {
  let on = false;                              // what the microphone was last told
  let last: Hearing | null = null;
  let cancelTail: (() => void) | null = null;  // set while the tail after a hold keeps the microphone on
  let tagged = false;                          // a frame tagged self or other has been seen

  // Calls to the microphone run one after another, so an off never overtakes the on before it.
  let calls: Promise<void> = Promise.resolve();
  let generation = 0;

  let waiting: Uint8Array[] = [];
  let waitingBytes = 0;
  let cancelChunk: (() => void) | null = null;

  function switchMic(next: boolean): void {
    on = next;
    const mine = ++generation;
    calls = calls
      .then(() => deps.mic(next))
      .then(
        (ok) => ok,
        () => false,
      )
      .then((ok) => {
        // Only the latest turn-on is reported: a refusal that was overtaken by an off says nothing true.
        if (next && mine === generation) deps.onMic(ok);
      });
  }

  function stopTail(): void {
    cancelTail?.();
    cancelTail = null;
  }

  function apply(state: Hearing): void {
    const allowed = state.front && state.worn && state.ready && !state.record;
    const holdMode = state.listen === 'hold';

    if (!allowed || !holdMode || state.held) {
      stopTail();
    } else if (on && last !== null && last.listen === 'hold' && last.held) {
      // A hold just ended: listen a little longer, so the last word is not cut.
      stopTail();
      cancelTail = deps.clock.after(HOLD_TAIL_MS, () => {
        cancelTail = null;
        send();
        if (last !== null) apply(last);
      });
    }

    last = { ...state };
    const should = allowed && (!holdMode || state.held || cancelTail !== null);
    if (should === on) return;
    if (!should) drop();
    switchMic(should);
  }

  function send(): void {
    cancelChunk?.();
    cancelChunk = null;
    if (waitingBytes === 0) return;
    const chunk = new Uint8Array(waitingBytes);
    let at = 0;
    for (const part of waiting) {
      chunk.set(part, at);
      at += part.length;
    }
    waiting = [];
    waitingBytes = 0;
    deps.out(chunk);
  }

  function drop(): void {
    cancelChunk?.();
    cancelChunk = null;
    waiting = [];
    waitingBytes = 0;
  }

  return {
    want: apply,

    frame(pcm, role) {
      if (role !== 'unknown') tagged = true;
      if (!on) {
        drop();
        return;
      }
      if (pcm.length === 0) return;

      const wearer = role === 'self' || (role === 'unknown' && !tagged);
      // A copy either way: the host may reuse its buffer, and silence keeps the length.
      waiting.push(wearer ? pcm.slice() : new Uint8Array(pcm.length));
      waitingBytes += pcm.length;

      if (waitingBytes >= CHUNK_BYTES) send();
      else if (cancelChunk === null) cancelChunk = deps.clock.after(CHUNK_MS, send);
    },
  };
}
