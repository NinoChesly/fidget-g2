// The one link to Fidget's server. It writes the hello on every new socket, passes events on,
// comes back by itself after a drop, and swaps to a fresh socket when the server asks (renew)
// without the link ever going down for it. What a renew carries over is kept in memory only, never
// stored or logged, and given back once, in the hello of the socket that renew opened.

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
export interface Hello { mode: 'sample' | 'account'; cheslyKey?: string; listen: 'always' | 'hold'; zone: string; picked?: string[] | 'all'; voices?: 'all' | 'mine'; arrived?: true; arrive?: Arrive; suggest?: false }
export type Voice = 'self' | 'other';
export interface Session {
  send(msg: ClientMessage): boolean;
  audio(pcm: Uint8Array, who?: Voice): void;   // a chunk in one voice, the wearer's when not said; a change of voice is named first
  reconnect(): void;
  close(): void;
}

const OPEN = 1;
const RETRY_MS = [500, 1000, 2000, 4000] as const;
const BACKLOG_MAX = 64_000;   // about two seconds of audio not yet sent: more is dropped rather than heard late

export function openSession(deps: {
  url: string;
  hello: () => Hello;
  socket: (url: string) => WebSocketLike;
  clock: Clock;
  onEvent: (e: ServerEvent) => void;
  onLink: (up: boolean) => void;
}): Session {
  let live: WebSocketLike | null = null;      // open, and the one whose events count
  let opening: WebSocketLike | null = null;   // connecting: a reconnect, or the new socket of a renew
  let retiring: WebSocketLike | null = null;  // the socket a renew replaced, closed once the new one is ready
  let renewing: { ws: WebSocketLike; carry: string | null } | null = null;   // the socket a renew opened, and the newest carry for its hello
  let up = false;
  let tries = 0;                              // connects since the last ready, for the wait before the next
  let cancelRetry: (() => void) | null = null;
  let ended = false;
  let voice: Voice = 'self';                  // the voice the live socket was last told; a new one starts in the wearer's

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
    voice = 'self';
    const carry = renewing?.ws === ws ? renewing.carry : null;
    renewing = null;
    ws.send(JSON.stringify(helloMessage(carry)));
    link(true);
  }

  function message(ws: WebSocketLike, data: unknown): void {
    if (ws !== live || typeof data !== 'string') return;
    let e: unknown;
    try {
      e = JSON.parse(data);
    } catch {
      return;
    }
    if (typeof e !== 'object' || e === null || Array.isArray(e)) return;
    const t = (e as { t?: unknown }).t;
    if (typeof t !== 'string') return;
    if (t === 'renew') {
      const carry = carryOf((e as { carry?: unknown }).carry);
      if (opening === null) renewing = { ws: connect(), carry };
      else if (renewing?.ws === opening) renewing = { ws: opening, carry };   // a newer renew before the socket opened: its carry is the newest
      return;
    }
    if (t === 'ready') {
      tries = 0;
      shut(retiring);
      retiring = null;
    }
    deps.onEvent(e as ServerEvent);
  }

  function lost(ws: WebSocketLike): void {
    if (ws === retiring) {
      shut(ws);
      retiring = null;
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
    link(false);
    if (opening === null) retry();
  }

  function retry(): void {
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
    shut(live);
    shut(opening);
    shut(retiring);
    live = opening = retiring = null;
    renewing = null;
  }

  function writable(): WebSocketLike | null {
    return live !== null && live.readyState === OPEN ? live : null;
  }

  connect();

  return {
    send(msg) {
      const ws = writable();
      if (ws === null) return false;
      ws.send(JSON.stringify(msg));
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
      connect();
    },
    close() {
      ended = true;
      closeAll();
    },
  };
}
