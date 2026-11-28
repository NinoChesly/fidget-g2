// The one link to Fidget's server. It writes the hello on every new socket, passes events on,
// comes back by itself after a drop, and swaps to a fresh socket when the server asks (renew)
// without the link ever going down for it. A session that could not start because the wearer's
// inbox did not answer is opened again after a wait that grows; when it was a renew's, the link goes
// back to the session it was to replace and tells it what the app wrote meanwhile. What a renew carries
// over is kept in memory only, never stored or logged, and given back once, in the hello of the socket that renew opened.
// A session the server refused because too many people on the network use it is tried again after a longer wait. The live
// socket is pinged every PING_MS; any frame from the server is an answer, and a socket that answers two pings in a row with
// nothing is let go as a drop is, since a link that dies without a close may never say so.

import { PROTOCOL_VERSION, carryOf, type ClientMessage, type ServerEvent } from '@fidget/shared';
import type { Arrive } from './types';
import type { Clock } from './clock';

/** The members of a browser WebSocket the session uses. The session sets binaryType to 'arraybuffer'. */
export interface WebSocketLike {
  binaryType: BinaryType;
  readonly readyState: number;
  readonly bufferedAmount: number;
  onopen: ((ev: Event) => void) | null;
  onmessage: ((ev: MessageEvent) => void) | null;
  onclose: ((ev: CloseEvent) => void) | null;
  onerror: ((ev: Event) => void) | null;
  send(data: string | BufferSource): void;
  close(): void;
}

// arrive: a script's one more new message on the sample inbox; suggest false: no reply suggested for a new message (the tour)
// me: the wearer's secret id, whose notes the server keeps; name: what he is called
export interface Hello { mode: 'sample' | 'account'; cheslyKey?: string; listen: 'always' | 'hold'; zone: string; picked?: string[] | 'all'; voices?: 'all' | 'mine'; arrived?: true; arrive?: Arrive; suggest?: false; me?: string; name?: string }
export type Voice = 'self' | 'other';
export interface Session {
  send(msg: ClientMessage): boolean;
  audio(pcm: Uint8Array, who?: Voice): void;   // a chunk in one voice, the wearer's when not said; a change of voice is named first
  reconnect(): void;
  close(): void;
}

const OPEN = 1;
const RETRY_MS = [500, 1000, 2000, 4000] as const;
// A session whose inbox did not answer as it started is opened again after these waits, the last one repeating.
const START_RETRY_MS = [2_000, 4_000, 8_000, 16_000, 30_000] as const;
// A session the server refused because the network holds as many as it allows is opened again after this wait.
const BUSY_RETRY_MS = 20_000;
const PING_MS = 4_000;        // with two missed, a link that died without a close is let go twelve seconds after its last frame
const PINGS_MISSED_MAX = 2;
const BACKLOG_MAX = 64_000;   // about two seconds of audio not yet sent: more is dropped rather than heard late
const UNTOLD_MAX = 100;       // messages kept for the session a renew is to replace; the oldest give way to newer ones

export function openSession(deps: {
  url: string;
  hello: () => Hello;
  socket: (url: string) => WebSocketLike;
  clock: Clock;
  onEvent: (e: ServerEvent) => void;
  onLink: (up: boolean) => void;
  clip?: () => string | null;   // the wearer's taught voice, as base64: every new socket is given it right after its hello
  reading?: () => boolean;      // he reads for his voice: a new socket is told so after its hello, so his reading is never a line
  forget?: () => boolean;       // with no clip: true when a forget of his voice is owed, and the new socket is told he has none
}): Session {
  let live: WebSocketLike | null = null;      // open, and the one whose events count
  let opening: WebSocketLike | null = null;   // connecting: a reconnect, or the new socket of a renew
  // The socket a renew replaced: closed once the new one is ready, or live again when the new one's session cannot start.
  let retiring: WebSocketLike | null = null;
  let renewing: { ws: WebSocketLike; carry: string | null } | null = null;   // the socket a renew opened, and the newest carry for its hello
  let up = false;
  let tries = 0;                              // connects since the last ready, for the wait before the next
  let greeted = false;                        // the live socket's session has said ready
  let failedStarts = 0;                       // sessions in a row whose inbox did not answer as they started
  let cancelRetry: (() => void) | null = null;
  let ended = false;
  // The voice the live socket was last told; a new one starts in the wearer's. null: not known, so the next chunk names its voice.
  let voice: Voice | null = 'self';
  // What the app wrote to a renew's socket before its session said ready, in order, kept in memory only until that session
  // is ready or cannot start. That session drops it; when it cannot start, the session the link goes back to is told it
  // instead. A send is never kept: it counts only in its window on the lens.
  let untold: string[] = [];
  let missed = 0;                             // pings the live socket has had no frame back for
  let cancelPing: (() => void) | null = null;

  function link(now: boolean): void {
    if (up === now) return;
    up = now;
    deps.onLink(now);
  }

  function shut(ws: WebSocketLike | null): void {
    if (ws === null) return;
    ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
    ws.close();
  }

  function helloMessage(carry: string | null): ClientMessage {
    const h = deps.hello();
    const more = {
      ...(h.picked === undefined ? {} : { picked: h.picked }),
      ...(h.voices === undefined ? {} : { voices: h.voices }),
      ...(h.arrived === true ? { arrived: true as const } : {}),
      ...(h.arrive === undefined ? {} : { arrive: h.arrive }),
      ...(h.suggest === false ? { suggest: false as const } : {}),
      ...(h.me === undefined ? {} : { me: h.me }),
      ...(h.name === undefined ? {} : { name: h.name }),
      ...(carry === null ? {} : { carry }),
    };
    return h.cheslyKey
      ? { t: 'hello', v: PROTOCOL_VERSION, mode: h.mode, cheslyKey: h.cheslyKey, listen: h.listen, zone: h.zone, ...more }
      : { t: 'hello', v: PROTOCOL_VERSION, mode: h.mode, listen: h.listen, zone: h.zone, ...more };
  }

  function connect(): WebSocketLike {
    const ws = deps.socket(deps.url);
    ws.binaryType = 'arraybuffer';
    opening = ws;
    ws.onopen = () => opened(ws);
    ws.onmessage = (ev) => message(ws, ev.data);
    ws.onclose = () => lost(ws);
    ws.onerror = () => lost(ws);
    return ws;
  }

  function opened(ws: WebSocketLike): void {
    if (ws !== opening) return;
    opening = null;
    if (live !== null) {
      shut(retiring);
      retiring = live;
    }
    live = ws;
    greeted = false;
    voice = 'self';
    untold = [];
    const carry = renewing?.ws === ws ? renewing.carry : null;
    renewing = null;
    ws.send(JSON.stringify(helloMessage(carry)));
    const clip = deps.clip?.() ?? null;
    if (clip !== null) ws.send(JSON.stringify({ t: 'clip', pcm: clip } satisfies ClientMessage));
    else if (deps.forget?.() === true) ws.send(JSON.stringify({ t: 'clip' } satisfies ClientMessage));
    if (deps.reading?.() === true) ws.send(JSON.stringify({ t: 'read', on: true } satisfies ClientMessage));
    link(true);
    missed = 0;
    ping();
  }

  /** The next ping of the live socket, in PING_MS: past PINGS_MISSED_MAX with nothing back, the socket is let go. */
  function ping(): void {
    cancelPing?.();
    cancelPing = deps.clock.after(PING_MS, () => {
      cancelPing = null;
      const ws = live;
      if (ws === null || ws.readyState !== OPEN) return;
      if (missed >= PINGS_MISSED_MAX) return lost(ws);
      missed++;
      ws.send(JSON.stringify({ t: 'ping' } satisfies ClientMessage));
      ping();
    });
  }

  function message(ws: WebSocketLike, data: unknown): void {
    if (ws !== live) return;
    missed = 0;   // any frame from the server answers the pings
    if (typeof data !== 'string') return;
    let e: unknown;
    try {
      e = JSON.parse(data);
    } catch {
      return;
    }
    if (typeof e !== 'object' || e === null || Array.isArray(e)) return;
    const t = (e as { t?: unknown }).t;
    if (typeof t !== 'string' || t === 'pong') return;
    if (t === 'renew') {
      const carry = carryOf((e as { carry?: unknown }).carry);
      if (opening === null) renewing = { ws: connect(), carry };
      else if (renewing?.ws === opening) renewing = { ws: opening, carry };   // a newer renew before the socket opened: its carry is the newest
      return;
    }
    if (t === 'ready') {
      tries = 0;
      failedStarts = 0;
      greeted = true;
      shut(retiring);
      retiring = null;
      untold = [];
    }
    if (t === 'error' && !greeted && (e as { kind?: unknown }).kind === 'chesly_down') return unstarted(ws, e as ServerEvent);
    if (t === 'error' && !greeted && (e as { kind?: unknown }).kind === 'busy') return refused(ws, e as ServerEvent);
    deps.onEvent(e as ServerEvent);
  }

  /** The live socket's session could not start: the wearer's inbox did not answer it. */
  function unstarted(ws: WebSocketLike, e: ServerEvent): void {
    if (retiring !== null) {
      // The session a renew opened: the one it was to take over from still works, so the link stays on that one, as when
      // the new socket fails to open, and nothing is said of it. It is told, in order, what the app wrote to the new one,
      // which dropped it before it could start; a socket already closing is told nothing, and its close brings a new session.
      // That socket's voice is not known here.
      shut(ws);
      live = retiring;
      retiring = null;
      greeted = true;
      voice = null;
      missed = 0;
      if (live.readyState === OPEN) for (const text of untold) live.send(text);
      untold = [];
      return;
    }
    // No session works on this link: the first error of a run is passed on, and a new session is opened after a wait.
    if (failedStarts === 0) deps.onEvent(e);
    const wait = START_RETRY_MS[Math.min(failedStarts, START_RETRY_MS.length - 1)];
    failedStarts++;
    cancelRetry?.();
    cancelRetry = deps.clock.after(wait, () => {
      cancelRetry = null;
      closeAll();
      link(false);
      connect();
    });
  }

  /**
   * The server refused the live socket's session: too many people on this network use it, and it closes the socket. A renew's
   * socket goes back to the session it was to replace, as when its session cannot start. Otherwise every refusal is passed on,
   * and a new session is opened after a wait that a close from the server does not cut short.
   */
  function refused(ws: WebSocketLike, e: ServerEvent): void {
    if (retiring !== null) return unstarted(ws, e);
    shut(ws);
    live = null;
    untold = [];
    deps.onEvent(e);
    cancelRetry?.();
    cancelRetry = deps.clock.after(BUSY_RETRY_MS, () => {
      cancelRetry = null;
      closeAll();
      link(false);
      connect();
    });
  }

  function lost(ws: WebSocketLike): void {
    if (ws === retiring) {
      shut(ws);
      retiring = null;
      untold = [];
      return;
    }
    if (ws === opening) {
      shut(ws);
      opening = null;
      renewing = null;
      if (live === null) retry();
      return;
    }
    if (ws !== live) return;
    shut(ws);
    shut(retiring);
    live = retiring = null;
    untold = [];
    link(false);
    if (opening === null) retry();
  }

  function retry(): void {
    cancelRetry?.();   // the wait to open again a session that could not start gives way to this one
    const wait = RETRY_MS[Math.min(tries, RETRY_MS.length - 1)];
    tries++;
    cancelRetry = deps.clock.after(wait, () => {
      cancelRetry = null;
      connect();
    });
  }

  function closeAll(): void {
    cancelRetry?.();
    cancelRetry = null;
    cancelPing?.();
    cancelPing = null;
    shut(live);
    shut(opening);
    shut(retiring);
    live = opening = retiring = null;
    renewing = null;
    untold = [];
  }

  function writable(): WebSocketLike | null {
    return live !== null && live.readyState === OPEN ? live : null;
  }

  connect();

  return {
    send(msg) {
      const ws = writable();
      if (ws === null) return false;
      const text = JSON.stringify(msg);
      ws.send(text);
      // A renew's socket whose session is not ready yet: kept for the session it is to replace, in case this one cannot start.
      if (retiring !== null && !greeted && msg.t !== 'send') {
        untold.push(text);
        if (untold.length > UNTOLD_MAX) untold.shift();
      }
      return true;
    },
    audio(pcm, who = 'self') {
      const ws = writable();
      if (ws === null || ws.bufferedAmount > BACKLOG_MAX) return;
      if (who !== voice) {
        voice = who;
        ws.send(JSON.stringify({ t: 'voice', who } satisfies ClientMessage));
      }
      ws.send(pcm as Uint8Array<ArrayBuffer>);   // audio from the glasses never sits in shared memory
    },
    reconnect() {
      if (ended) return;
      closeAll();
      link(false);
      tries = 0;
      failedStarts = 0;
      connect();
    },
    close() {
      ended = true;
      closeAll();
    },
  };
}
