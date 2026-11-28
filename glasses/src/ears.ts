// The ears: they decide when the glasses' microphone is on, and what of what they hear leaves the
// phone, gathered into chunks so the socket carries a few writes a second. With only the wearer's
// voice, anyone else's is replaced by silence of the same length. With the whole conversation,
// another voice leaves the phone as itself, in chunks of its own, unless it is so much quieter than
// the wearer that it cannot be part of the conversation: then it too leaves as silence. The glasses' tag is a
// guess made frame by frame, so a change of voice counts only once the new tag has held for a quarter of a second.

import type { Clock } from './clock';
import { dbfs, levelOf } from './meter';
import type { Voice } from './session';

export interface Hearing {
  listen: 'always' | 'hold';
  held: boolean;
  record: boolean;   // off the record
  front: boolean;
  worn: boolean;
  ready: boolean;
  voices: 'all' | 'mine';   // the whole conversation, or only the wearer's voice
  reading?: boolean;        // he reads for his voice: the microphone is on with no hold, and off the record too, as he asked
}

export const CHUNK_BYTES = 3200;     // 100 ms
export const CHUNK_MS = 150;
export const HOLD_TAIL_MS = 600;
export const LEVELS_MS = 30_000;     // the wearer's level is the median of their voiced chunks this far back
// Another voice this far under the wearer's level is not in the conversation. By distance alone a friend across a table
// is about 20 dB under the wearer's mouth; 26 holds until a sitting on glasses measures it (the gap is logged).
export const QUIET_UNDER_DB = 26;
export const OTHER_HOLD_MS = 600;    // once another voice passes, it passes this long: the soft ends of words are not cut
export const SWITCH_MS = 250;        // a new voice tag counts once it has held this long
const SWITCH_BYTES = SWITCH_MS * 32; // 16 kHz, 16-bit mono
const GAP_LOG_MS = 1000;             // the gap is logged at most this often
// The glasses refuse the microphone until the lens has its first page, and may refuse it now and then after: a refusal
// is asked again this much later, this many times, while the microphone is still wanted.
export const MIC_RETRY_MS = 1000;
const MIC_RETRIES = 3;

type Role = 'self' | 'other' | 'unknown';

export function createEars(deps: {
  mic: (on: boolean) => Promise<boolean>;
  out: (pcm: Uint8Array, who: Voice) => void;   // a chunk, all in one voice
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
  let waitingWho: Voice = 'self';
  let cancelChunk: (() => void) | null = null;
  let voice: Voice = 'self';                   // the voice frames go in now
  let probe: { frames: Uint8Array[]; bytes: number } | null = null;   // frames tagged with the other voice, not yet long enough to switch
  let otherUntil = -Infinity;                  // another voice passes until then, however quiet
  let gapLoggedAt = -Infinity;

  // The wearer's voiced chunks of the last 30 seconds: when each was sent, and how loud it was.
  let levels: { at: number; db: number }[] = [];

  /** The median loudness of the wearer's voiced chunks of the last 30 seconds, or null when there are none. */
  function wearerLevel(): number | null {
    const since = deps.clock.now() - LEVELS_MS;
    levels = levels.filter((l) => l.at >= since);
    if (levels.length === 0) return null;
    const dbs = levels.map((l) => l.db).sort((a, b) => a - b);
    const mid = Math.floor(dbs.length / 2);
    return dbs.length % 2 === 1 ? dbs[mid] : (dbs[mid - 1] + dbs[mid]) / 2;
  }

  let retries = 0;
  let cancelRetry: (() => void) | null = null;

  function switchMic(next: boolean, again = false): void {
    cancelRetry?.();
    cancelRetry = null;
    if (!again) retries = 0;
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
        if (!next || mine !== generation) return;
        deps.onMic(ok);
        if (ok || retries >= MIC_RETRIES) return;
        retries++;
        cancelRetry = deps.clock.after(MIC_RETRY_MS, () => {
          cancelRetry = null;
          if (on && mine === generation) switchMic(true, true);
        });
      });
  }

  function stopTail(): void {
    cancelTail?.();
    cancelTail = null;
  }

  function apply(state: Hearing): void {
    const reading = state.reading === true;
    const allowed = state.front && state.worn && state.ready && (!state.record || reading);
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
    const should = allowed && (reading || !holdMode || state.held || cancelTail !== null);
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
    const db = dbfs(chunk);
    if (waitingWho === 'self') {
      // Voiced: loud enough to wake the meter while the wearer holds.
      if (levelOf(chunk) >= 2) levels.push({ at: deps.clock.now(), db });
      deps.out(chunk, 'self');
      return;
    }
    const wearer = wearerLevel();
    const now = deps.clock.now();
    if (wearer !== null && levelOf(chunk) >= 2 && now - gapLoggedAt >= GAP_LOG_MS) {
      gapLoggedAt = now;
      console.info('fidget:ears other gap', Math.round(wearer - db));
    }
    const near = wearer === null || db >= wearer - QUIET_UNDER_DB;
    const passes = near || now < otherUntil;
    if (near) otherUntil = now + OTHER_HOLD_MS;
    deps.out(passes ? chunk : new Uint8Array(chunk.length), 'other');
  }

  /** A frame into the chunk of the voice that is speaking. A chunk never mixes voices: what waits goes first. */
  function put(pcm: Uint8Array): void {
    if (waitingBytes > 0 && voice !== waitingWho) send();
    waitingWho = voice;
    waiting.push(pcm);
    waitingBytes += pcm.length;
    if (waitingBytes >= CHUNK_BYTES) send();
    else if (cancelChunk === null) cancelChunk = deps.clock.after(CHUNK_MS, send);
  }

  function drop(): void {
    cancelChunk?.();
    cancelChunk = null;
    waiting = [];
    waitingBytes = 0;
    probe = null;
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

      // While the temple is held the line is the wearer's, whatever the glasses guessed of a frame. With only the
      // wearer's voice it is not: what the glasses tag as another voice never leaves the phone, held or not.
      const held = last?.held === true && last.voices !== 'mine';
      const wearer = held || role === 'self' || (role === 'unknown' && !tagged);
      // Hold to talk, or only the wearer's voice: everything goes in his voice, anyone else's as silence.
      const all = last?.voices === 'all' && last.listen === 'always';
      // A copy either way: the host may reuse its buffer, and silence keeps the length.
      const data = wearer || all ? pcm.slice() : new Uint8Array(pcm.length);
      if (!all) {
        voice = 'self';
        probe = null;
        put(data);
        return;
      }
      // A quiet frame with no tag is the pause of whoever is speaking: the wearer's line ends on it.
      const who: Voice = wearer ? 'self' : role === 'unknown' && levelOf(pcm) < 2 ? voice : 'other';
      if (who === voice) {
        // A tag that flickered: its frames stay in the voice that is speaking.
        if (probe !== null) for (const f of probe.frames) put(f);
        probe = null;
        put(data);
        return;
      }
      probe ??= { frames: [], bytes: 0 };
      probe.frames.push(data);
      probe.bytes += data.length;
      if (probe.bytes < SWITCH_BYTES) return;
      const frames = probe.frames;
      probe = null;
      voice = who;
      for (const f of frames) put(f);
    },
  };
}
