// A session's life on the app's side: a session that could not start because the wearer's inbox did not answer, what the
// phone says until one is ready, and what a session is told after a ready. Fakes only.

import { describe, expect, it } from 'vitest';
import type { ClientMessage, ServerEvent } from '@fidget/shared';
import { createController } from '../src/controller';
import type { PhoneState } from '../src/phone';
import { openSession, type Hello, type WebSocketLike } from '../src/session';
import type { Card } from '../src/types';
import { fakeClock } from './fake-clock';

const URL = 'ws://127.0.0.1:8842/session';
const READY: ServerEvent = { t: 'ready', v: 1, mode: 'account', listen: 'always', voices: 'all' };
const DOWN: ServerEvent = { t: 'error', kind: 'chesly_down' };
const HELLO: Hello = { mode: 'account', cheslyKey: 'ck_live_0123456789abcdef', listen: 'always', zone: 'Europe/Helsinki' };

/** A socket the test drives by hand: it opens, speaks and closes only when told to. */
class FakeSocket implements WebSocketLike {
  binaryType: BinaryType = 'blob';
  readyState = 0;
  bufferedAmount = 0;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  readonly written: (string | Uint8Array)[] = [];
  closed = false;

  send(data: string | BufferSource): void {
    if (this.readyState !== 1) throw new Error('send on a socket that is not open');
    this.written.push(typeof data === 'string' ? data : new Uint8Array(data as ArrayBuffer));
  }

  close(): void {
    this.closed = true;
    this.readyState = 3;
  }

  open(): void {
    this.readyState = 1;
    this.onopen?.(new Event('open'));
  }

  event(e: ServerEvent): void {
    this.onmessage?.({ data: JSON.stringify(e) } as MessageEvent);
  }

  drop(): void {
    this.readyState = 3;
    this.onerror?.(new Event('error'));
    this.onclose?.({ code: 1006 } as CloseEvent);
  }

  messages(): ClientMessage[] {
    return this.written.filter((w): w is string => typeof w === 'string').map((w) => JSON.parse(w) as ClientMessage);
  }
}

function link() {
  const clock = fakeClock(1_000);
  const sockets: FakeSocket[] = [];
  const events: ServerEvent[] = [];
  const links: boolean[] = [];
  const session = openSession({
    url: URL,
    hello: () => HELLO,
    socket: () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s;
    },
    clock,
    onEvent: (e) => events.push(e),
    onLink: (up) => links.push(up),
  });
  return { clock, sockets, events, links, session, last: () => sockets[sockets.length - 1] };
}

/** How long, in ms, until the link opens its next socket; null when none opens within a minute. */
function nextOpenIn(t: ReturnType<typeof link>): number | null {
  const before = t.sockets.length;
  for (let ms = 1; ms <= 60_000; ms += 1) {
    t.clock.advance(1);
    if (t.sockets.length > before) return ms;
  }
  return null;
}

describe('a session that could not start because the inbox did not answer', () => {
  it('is opened again after a wait, with a fresh hello, and the first error alone is passed on', () => {
    const t = link();
    const first = t.last();
    first.open();
    first.event(DOWN);
    expect(t.events).toEqual([DOWN]);
    expect(nextOpenIn(t)).toBe(2_000);
    expect(first.closed).toBe(true);
    expect(t.links).toEqual([true, false]);
    const second = t.last();
    second.open();
    expect(t.links).toEqual([true, false, true]);
    expect(second.messages()).toEqual([{ t: 'hello', v: 1, ...HELLO }]);
    second.event(DOWN);
    expect(t.events).toEqual([DOWN]);                  // the lens is not lit again for each try
    expect(nextOpenIn(t)).toBe(4_000);
    t.last().open();
    t.last().event(READY);
    expect(t.events).toEqual([DOWN, READY]);
    expect(nextOpenIn(t)).toBeNull();
  });

  it('waits 2, 4, 8, 16 and then 30 s between tries, for as long as it takes', () => {
    const t = link();
    const waits: (number | null)[] = [];
    for (let i = 0; i < 7; i += 1) {
      t.last().open();
      t.last().event(DOWN);
      waits.push(nextOpenIn(t));
    }
    expect(waits).toEqual([2_000, 4_000, 8_000, 16_000, 30_000, 30_000, 30_000]);
  });

  it('starts the waits over after a ready, and says the next failure again', () => {
    const t = link();
    t.last().open();
    t.last().event(DOWN);
    expect(nextOpenIn(t)).toBe(2_000);
    t.last().open();
    t.last().event(READY);
    t.last().drop();                                   // the link drops: it comes back at once, and that session cannot start
    expect(nextOpenIn(t)).toBe(500);
    t.last().open();
    t.last().event(DOWN);
    expect(t.events).toEqual([DOWN, READY, DOWN]);
    expect(nextOpenIn(t)).toBe(2_000);
  });

  it('is left alone when it cannot start for a reason a wait does not change: a refused key, no plan, the sample resting', () => {
    for (const kind of ['chesly_key', 'chesly_plan', 'off'] as const) {
      const t = link();
      t.last().open();
      t.last().event({ t: 'error', kind });
      expect(t.events).toEqual([{ t: 'error', kind }]);
      expect(nextOpenIn(t)).toBeNull();
    }
  });

  it('passes on an inbox error once the session is ready, and opens nothing new for it', () => {
    const t = link();
    t.last().open();
    t.last().event(READY);
    t.last().event(DOWN);
    expect(t.events).toEqual([READY, DOWN]);
    expect(nextOpenIn(t)).toBeNull();
  });

  it('keeps a renew\'s old session when the new one cannot start: the link stays on it, and nothing is said', () => {
    const t = link();
    const first = t.last();
    first.open();
    first.event(READY);
    t.session.audio(new Uint8Array([1]), 'other');
    first.event({ t: 'renew', carry: 'opaque' });
    const second = t.last();
    second.open();
    second.event(DOWN);
    expect(second.closed).toBe(true);
    expect(first.closed).toBe(false);
    expect(t.events).toEqual([READY]);
    expect(t.links).toEqual([true]);
    expect(t.session.send({ t: 'now' })).toBe(true);
    expect(first.messages()).toContainEqual({ t: 'now' });
    first.event({ t: 'catch', kind: null });
    expect(t.events).toEqual([READY, { t: 'catch', kind: null }]);
    // The old socket's voice is not known here: the next chunk names its own.
    t.session.audio(new Uint8Array([2]), 'other');
    expect(first.written.slice(-2)).toEqual([JSON.stringify({ t: 'voice', who: 'other' }), new Uint8Array([2])]);
    expect(nextOpenIn(t)).toBeNull();
  });

  it('opens one socket only when the link drops while it waits to open again', () => {
    const t = link();
    t.last().open();
    t.last().event(DOWN);
    t.clock.advance(1_000);
    t.last().drop();
    expect(t.links).toEqual([true, false]);
    expect(nextOpenIn(t)).toBe(500);
    expect(nextOpenIn(t)).toBeNull();
  });

  it('opens at once, once, on reconnect() while it waits, and says a failure after it again', () => {
    const t = link();
    t.last().open();
    t.last().event(DOWN);
    t.clock.advance(1_000);
    t.session.reconnect();
    expect(t.sockets).toHaveLength(2);
    t.last().open();
    t.last().event(DOWN);
    expect(t.events).toEqual([DOWN, DOWN]);
    expect(nextOpenIn(t)).toBe(2_000);
    expect(t.sockets).toHaveLength(3);
  });

  it('opens nothing more after close()', () => {
    const t = link();
    t.last().open();
    t.last().event(DOWN);
    t.session.close();
    expect(nextOpenIn(t)).toBeNull();
    expect(t.sockets).toHaveLength(1);
  });
});

/** A controller with the least it needs, its phone page and its cards recorded. */
function controller() {
  const clock = fakeClock(0);
  const phones: PhoneState[] = [];
  const cards: Card[] = [];
  const written: ClientMessage[] = [];
  const store = new Map<string, string>();
  const c = createController({
    set: (card) => cards.push(card), settled: () => true, redraw: () => {}, restyle: () => {}, hold: () => {},
    session: { send: (m) => { written.push(m); return true; }, reconnect: () => {} },
    hear: () => {},
    store: { get: async (k) => store.get(k) ?? '', set: async (k, v) => { store.set(k, v); } },
    clock, today: () => '2026-11-24', zone: 'Europe/Helsinki', exit: () => {}, phone: (s) => phones.push({ ...s }), scripted: false,
  });
  return { c, clock, cards, written, store, status: () => phones.at(-1)!.status };
}

describe('what the phone says while no session is ready', () => {
  it('says starting, never listening, until a session says ready, and while one that could not start is opened again', async () => {
    const h = controller();
    await h.c.start();
    h.c.link(true);
    expect(h.status()).toBe('starting');
    h.c.event(DOWN);
    expect(h.cards.at(-1)).toEqual({ k: 'error', kind: 'chesly_down' });
    expect(h.status()).toBe('starting');
    h.c.link(false);                                    // the link opens a new session after its wait
    h.c.link(true);
    expect(h.status()).toBe('starting');
    h.c.event(READY);
    expect(h.status()).toBe('listening');
  });

  it('says starting while the link is down, and offline once it has been down a while', async () => {
    const h = controller();
    await h.c.start();
    h.c.link(true);
    h.c.event(READY);
    h.c.link(false);
    expect(h.status()).toBe('starting');
    h.clock.advance(3_000);
    expect(h.status()).toBe('offline');
  });

  it('still says what keeps it from starting: a key that was refused, or the sample resting', async () => {
    const h = controller();
    await h.c.start();
    h.c.link(true);
    h.c.event({ t: 'error', kind: 'chesly_key' });
    expect(h.status()).toBe('notsetup');
    const g = controller();
    await g.c.start();
    g.c.link(true);
    g.c.event({ t: 'error', kind: 'off' });
    expect(g.status()).toBe('paused');
  });
});

describe('what a session is told after a ready', () => {
  const ASKED = 'How far away is the moon?';
  const SAID = 'About 384,000 km, a little over a light-second.';
  /** A whisper as the server sends it, whole on the lens, then a swipe that hushes him. */
  function hushed(h: ReturnType<typeof controller>): void {
    h.c.event({ t: 'whisper', asked: ASKED });
    h.c.event({ t: 'words', text: SAID });
    h.c.event({ t: 'answer', text: SAID, person: null, source: null, quiet: true });
    h.c.input({ t: 'down' });
  }
  const hushes = (h: ReturnType<typeof controller>) => h.written.filter((m) => m.t === 'hush');

  it('is what is left of the hush, never a new five minutes, and nothing once it is over', async () => {
    const h = controller();
    await h.c.start();
    h.c.link(true);
    h.c.event({ ...READY, mode: 'sample' } as ServerEvent);
    hushed(h);
    expect(hushes(h)).toEqual([{ t: 'hush' }]);
    h.clock.advance(4 * 60_000);
    h.c.event({ ...READY, mode: 'sample', voices: 'mine' } as ServerEvent);   // the phone page changed whose voices he hears
    expect(hushes(h)).toEqual([{ t: 'hush' }, { t: 'hush', forMs: 60_000 }]);
    h.clock.advance(59_000);
    h.c.event({ ...READY, mode: 'sample' } as ServerEvent);                   // a new session, a second before the end
    expect(hushes(h).at(-1)).toEqual({ t: 'hush', forMs: 1_000 });
    h.clock.advance(1_000);
    h.c.event({ ...READY, mode: 'sample' } as ServerEvent);
    expect(hushes(h)).toHaveLength(3);
  });

  it('is still that he is off the record, and the open promises, as each ready brings', async () => {
    const leo = { id: 'p1', text: 'Send Leo the deck by Friday.', mine: true, name: 'Leo', person: null, due: null, at: '2026-11-24T14:05:00+02:00', from: 'talk' as const };
    const h = controller();
    h.store.set('fidget.pledges', JSON.stringify([leo]));
    await h.c.start();
    h.c.link(true);
    h.c.event({ ...READY, mode: 'sample' } as ServerEvent);
    h.c.setRecord(true);
    h.written.length = 0;
    h.c.event({ ...READY, mode: 'sample' } as ServerEvent);
    expect(h.written).toEqual([{ t: 'record', off: true }, { t: 'pledges', open: [leo] }]);
  });
});
