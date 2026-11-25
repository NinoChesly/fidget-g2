import { parseClientMessage } from '@fidget/shared';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import type { ClientMessage, ServerEvent } from '@fidget/shared';
import { openSession, type Hello, type WebSocketLike } from '../src/session';
import { fakeClock } from './fake-clock';

const URL = 'ws://127.0.0.1:8787/session';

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

  constructor(readonly url: string) {}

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

  text(data: string): void {
    this.onmessage?.({ data } as MessageEvent);
  }

  event(e: ServerEvent | Record<string, unknown>): void {
    this.text(JSON.stringify(e));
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

const READY: ServerEvent = { t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' };

function setup(hello: Hello = { mode: 'sample', listen: 'always', zone: 'Europe/Helsinki' }) {
  const clock = fakeClock(1_000);
  const sockets: FakeSocket[] = [];
  const events: ServerEvent[] = [];
  const links: boolean[] = [];
  let current = hello;
  const session = openSession({
    url: URL,
    hello: () => current,
    socket: (url) => {
      const s = new FakeSocket(url);
      sockets.push(s);
      return s;
    },
    clock,
    onEvent: (e) => events.push(e),
    onLink: (up) => links.push(up),
  });
  return {
    clock,
    sockets,
    events,
    links,
    session,
    last: () => sockets[sockets.length - 1],
    setHello: (h: Hello) => {
      current = h;
    },
  };
}

describe('openSession', () => {
  it('takes a browser WebSocket as it is', () => {
    expectTypeOf<WebSocket>().toExtend<WebSocketLike>();
  });

  it('opens one socket at once, for binary frames as array buffers', () => {
    const t = setup();
    expect(t.sockets).toHaveLength(1);
    expect(t.last().url).toBe(URL);
    expect(t.last().binaryType).toBe('arraybuffer');
    expect(t.links).toEqual([]);
  });

  it('writes the hello first and reports the link up when the socket opens', () => {
    const t = setup();
    t.last().open();
    expect(t.last().messages()).toEqual([{ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki' }]);
    expect(t.links).toEqual([true]);
    expect(t.session.send({ t: 'drop' })).toBe(true);
    expect(t.last().messages()).toEqual([
      { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki' },
      { t: 'drop' },
    ]);
  });

  it('puts the key in the hello only in account mode', () => {
    const t = setup({ mode: 'account', cheslyKey: 'ck_live_0123456789abcdef', listen: 'hold', zone: 'UTC' });
    t.last().open();
    expect(t.last().messages()[0]).toEqual({ t: 'hello', v: 1, mode: 'account', cheslyKey: 'ck_live_0123456789abcdef', listen: 'hold', zone: 'UTC' });
  });

  it('puts who is picked in the hello when the wearer picked', () => {
    const t = setup({ mode: 'sample', listen: 'always', zone: 'UTC', picked: ['s_mia'] });
    t.last().open();
    expect(t.last().messages()[0]).toEqual({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC', picked: ['s_mia'] });
    const u = setup({ mode: 'account', cheslyKey: 'ck_live_0123456789abcdef', listen: 'hold', zone: 'UTC', picked: 'all' });
    u.last().open();
    expect(u.last().messages()[0]).toEqual({ t: 'hello', v: 1, mode: 'account', cheslyKey: 'ck_live_0123456789abcdef', listen: 'hold', zone: 'UTC', picked: 'all' });
  });

  it("says in the hello that only the wearer's voice may be heard, and says nothing for the whole conversation", () => {
    const t = setup({ mode: 'sample', listen: 'always', zone: 'UTC', voices: 'mine' });
    t.last().open();
    expect(t.last().messages()[0]).toEqual({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC', voices: 'mine' });
    const u = setup({ mode: 'account', cheslyKey: 'ck_live_0123456789abcdef', listen: 'hold', zone: 'UTC', picked: ['s_mia'], voices: 'mine' });
    u.last().open();
    expect(u.last().messages()[0]).toEqual({ t: 'hello', v: 1, mode: 'account', cheslyKey: 'ck_live_0123456789abcdef', listen: 'hold', zone: 'UTC', picked: ['s_mia'], voices: 'mine' });
  });

  it('says in the hello that the sample inbox has already brought its new message', () => {
    const t = setup({ mode: 'sample', listen: 'always', zone: 'UTC', arrived: true });
    t.last().open();
    expect(t.last().messages()[0]).toEqual({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC', arrived: true });
    const u = setup({ mode: 'sample', listen: 'always', zone: 'UTC', picked: ['s_mia'], voices: 'mine', arrived: true });
    u.last().open();
    expect(u.last().messages()[0]).toEqual({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC', picked: ['s_mia'], voices: 'mine', arrived: true });
  });

  it('says in the hello the one more new message a script asks for, and that the tour wants no reply suggested for a new message', () => {
    const arrive = { chat: 's_leo', text: 'Where are you meeting Jonas before the match?', afterMs: 60_000 };
    const t = setup({ mode: 'sample', listen: 'always', zone: 'UTC', picked: [], arrive });
    t.last().open();
    expect(t.last().messages()[0]).toEqual({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC', picked: [], arrive });
    const u = setup({ mode: 'sample', listen: 'always', zone: 'UTC', arrived: true, suggest: false });
    u.last().open();
    expect(u.last().messages()[0]).toEqual({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC', arrived: true, suggest: false });
    // and the server's own reading keeps both
    expect(parseClientMessage(JSON.stringify(t.last().messages()[0]))).toBeTruthy();
  });

  it('passes events on to onEvent', () => {
    const t = setup();
    t.last().open();
    t.last().event(READY);
    t.last().event({ t: 'catch', kind: 'tell' });
    t.last().event({ t: 'words', text: 'Running late,' });
    expect(t.events).toEqual([READY, { t: 'catch', kind: 'tell' }, { t: 'words', text: 'Running late,' }]);
  });

  it('ignores what does not parse or has no string t, and passes on an event it does not know', () => {
    const t = setup();
    t.last().open();
    t.last().text('{not json');
    t.last().text('null');
    t.last().text('[1, 2]');
    t.last().text('"ready"');
    t.last().text('{"kind":"tell"}');
    t.last().text('{"t":7}');
    t.last().onmessage?.({ data: new ArrayBuffer(4) } as MessageEvent);
    expect(t.events).toEqual([]);
    t.last().text('{ "t": "new_thing" }');
    expect(t.events).toEqual([{ t: 'new_thing' }]);
  });

  it('reconnects after a drop at 500, 1000, 2000, 4000 and 4000 ms', () => {
    const t = setup();
    t.last().open();
    t.last().drop();
    expect(t.links).toEqual([true, false]);
    for (const wait of [500, 1000, 2000, 4000, 4000]) {
      const before = t.sockets.length;
      t.clock.advance(wait - 1);
      expect(t.sockets).toHaveLength(before);
      t.clock.advance(1);
      expect(t.sockets).toHaveLength(before + 1);
      t.last().drop();
    }
    expect(t.links).toEqual([true, false]);
  });

  it('starts again at 500 ms once a ready has arrived', () => {
    const t = setup();
    t.last().open();
    t.last().drop();
    t.clock.advance(500);
    t.last().drop();
    t.clock.advance(1000);
    t.last().drop();
    t.clock.advance(2000);
    t.last().open();
    expect(t.links).toEqual([true, false, true]);
    t.last().event(READY);
    t.last().drop();
    expect(t.links).toEqual([true, false, true, false]);
    const before = t.sockets.length;
    t.clock.advance(499);
    expect(t.sockets).toHaveLength(before);
    t.clock.advance(1);
    expect(t.sockets).toHaveLength(before + 1);
  });

  it('does not start again at 500 ms for a socket that opened and dropped without a ready', () => {
    const t = setup();
    t.last().open();
    t.last().drop();
    t.clock.advance(500);
    t.last().open();
    t.last().drop();
    const before = t.sockets.length;
    t.clock.advance(999);
    expect(t.sockets).toHaveLength(before);
    t.clock.advance(1);
    expect(t.sockets).toHaveLength(before + 1);
  });

  it('swaps sockets on renew without reporting the link down', () => {
    const t = setup();
    const first = t.last();
    first.open();
    first.event(READY);
    first.event({ t: 'renew' });
    expect(t.sockets).toHaveLength(2);
    const second = t.last();
    expect(second.binaryType).toBe('arraybuffer');
    expect(t.events).toEqual([READY]);

    first.event({ t: 'heard', text: 'still the first', final: false });
    expect(t.events).toHaveLength(2);

    second.open();
    expect(second.messages()).toEqual([{ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki' }]);
    first.event({ t: 'heard', text: 'from the old socket', final: true });
    expect(t.events).toHaveLength(2);
    expect(first.closed).toBe(false);

    expect(t.session.send({ t: 'drop' })).toBe(true);
    expect(second.messages()).toContainEqual({ t: 'drop' });
    expect(first.messages()).not.toContainEqual({ t: 'drop' });

    second.event(READY);
    expect(first.closed).toBe(true);
    expect(t.events).toEqual([READY, { t: 'heard', text: 'still the first', final: false }, READY]);

    first.drop();
    expect(t.links).toEqual([true]);
    t.clock.advance(10_000);
    expect(t.sockets).toHaveLength(2);
  });

  it('gives the carry back once, in the hello of the socket the renew opened, and never after a plain reconnect', () => {
    const t = setup();
    const first = t.last();
    first.open();
    first.event(READY);
    first.event({ t: 'renew', carry: 'opaque-1' });
    expect(t.events).toEqual([READY]);                       // the renew and its carry never reach the app
    const second = t.last();
    second.open();
    expect(second.messages()[0]).toEqual({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', carry: 'opaque-1' });
    second.event(READY);
    second.drop();                                           // the link drops: the reconnect brings no carry
    t.clock.advance(500);
    const third = t.last();
    third.open();
    expect(third.messages()[0]).toEqual({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki' });
    third.event(READY);
    t.session.reconnect();
    t.last().open();
    expect(t.last().messages()[0]).not.toHaveProperty('carry');
  });

  it('keeps only the newest carry, and none that is not a good one', () => {
    const t = setup();
    const first = t.last();
    first.open();
    first.event(READY);
    first.event({ t: 'renew', carry: 'older' });
    first.event({ t: 'renew', carry: 'newer' });
    expect(t.sockets).toHaveLength(2);
    t.last().open();
    expect(t.last().messages()[0]).toMatchObject({ carry: 'newer' });
    t.last().event(READY);
    for (const carry of [3, '', 'x'.repeat(16_385)]) {
      t.last().event({ t: 'renew', carry });
      t.last().open();
      expect(t.last().messages()[0]).not.toHaveProperty('carry');
      t.last().event(READY);
    }
  });

  it('forgets the carry when the renewed socket fails to open, so a later socket never brings it', () => {
    const t = setup();
    const first = t.last();
    first.open();
    first.event(READY);
    first.event({ t: 'renew', carry: 'lost' });
    t.last().drop();
    first.drop();
    t.clock.advance(500);
    t.last().open();
    expect(t.last().messages()[0]).not.toHaveProperty('carry');
  });

  it('still gives the carry to the renewed socket when the old link drops while it connects', () => {
    const t = setup();
    const first = t.last();
    first.open();
    first.event(READY);
    first.event({ t: 'renew', carry: 'kept' });
    const second = t.last();
    first.drop();
    second.open();
    expect(second.messages()[0]).toMatchObject({ carry: 'kept' });
  });

  it('writes the carry to no log', () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => {}));
    try {
      const t = setup();
      t.last().open();
      t.last().event(READY);
      t.last().event({ t: 'renew', carry: 'secret-talk' });
      t.last().open();
      t.last().event(READY);
      for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain('secret-talk');
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
  });

  it('carries on over the new socket when the old one closes first', () => {
    const t = setup();
    const first = t.last();
    first.open();
    first.event(READY);
    first.event({ t: 'renew' });
    const second = t.last();
    second.open();
    first.drop();
    expect(t.links).toEqual([true]);
    second.event(READY);
    expect(t.events).toEqual([READY, READY]);
    t.clock.advance(10_000);
    expect(t.sockets).toHaveLength(2);
  });

  it('opens a new socket after the link drops while the renewed one is still connecting, reporting the link up once', () => {
    const t = setup();
    const first = t.last();
    first.open();
    first.event(READY);
    first.event({ t: 'renew' });
    const second = t.last();
    first.drop();
    expect(t.links).toEqual([true, false]);
    second.open();
    expect(t.links).toEqual([true, false, true]);
    second.event(READY);
    expect(t.events).toEqual([READY, READY]);
    t.clock.advance(10_000);
    expect(t.sockets).toHaveLength(2);
  });

  it('keeps the old socket when the renewed one fails to open', () => {
    const t = setup();
    const first = t.last();
    first.open();
    first.event(READY);
    first.event({ t: 'renew' });
    t.last().drop();
    expect(t.links).toEqual([true]);
    expect(t.session.send({ t: 'drop' })).toBe(true);
    expect(first.messages()).toContainEqual({ t: 'drop' });
    first.event({ t: 'catch', kind: null });
    expect(t.events).toEqual([READY, { t: 'catch', kind: null }]);
  });

  it('writes nothing and returns false while no socket is open', () => {
    const t = setup();
    expect(t.session.send({ t: 'drop' })).toBe(false);
    t.session.audio(new Uint8Array(320));
    t.last().open();
    t.last().drop();
    expect(t.session.send({ t: 'send', draft: 'd1' })).toBe(false);
    t.session.audio(new Uint8Array(320));
    expect(t.sockets[0].written).toHaveLength(1);
  });

  it('writes audio as one binary frame', () => {
    const t = setup();
    t.last().open();
    const pcm = new Uint8Array([1, 2, 3, 4]);
    t.session.audio(pcm);
    expect(t.last().written[1]).toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(typeof t.last().written[1]).not.toBe('string');
  });

  it('names the voice before the first chunk in another voice and before the next in the wearer\'s, and never for the wearer\'s alone', () => {
    const t = setup();
    t.last().open();
    const a = new Uint8Array([1, 1]);
    const b = new Uint8Array([2, 2]);
    t.session.audio(a, 'self');
    t.session.audio(a);
    t.session.audio(b, 'other');
    t.session.audio(b, 'other');
    t.session.audio(a, 'self');
    expect(t.last().written.slice(1)).toEqual([a, a, JSON.stringify({ t: 'voice', who: 'other' }), b, b, JSON.stringify({ t: 'voice', who: 'self' }), a]);
  });

  it('starts every new socket in the wearer\'s voice, as the server does, so another voice is named again there', () => {
    const t = setup();
    const first = t.last();
    first.open();
    first.event(READY);
    t.session.audio(new Uint8Array([2]), 'other');
    first.event({ t: 'renew' });
    const second = t.last();
    second.open();
    t.session.audio(new Uint8Array([3]), 'other');
    expect(second.written.slice(1)).toEqual([JSON.stringify({ t: 'voice', who: 'other' }), new Uint8Array([3])]);
    second.drop();
    t.clock.advance(500);
    const third = t.last();
    third.open();
    t.session.audio(new Uint8Array([4]), 'self');
    t.session.audio(new Uint8Array([5]), 'other');
    expect(third.written.slice(1)).toEqual([new Uint8Array([4]), JSON.stringify({ t: 'voice', who: 'other' }), new Uint8Array([5])]);
  });

  it('drops audio while the socket still holds more than two seconds of it unsent, so nothing lags behind the talk', () => {
    const t = setup();
    t.last().open();
    t.last().bufferedAmount = 64_001;
    t.session.audio(new Uint8Array([1]), 'other');
    expect(t.last().written).toHaveLength(1);
    t.last().bufferedAmount = 64_000;
    t.session.audio(new Uint8Array([2]), 'other');
    expect(t.last().written.slice(1)).toEqual([JSON.stringify({ t: 'voice', who: 'other' }), new Uint8Array([2])]);
  });

  it('writes no voice and no audio while no socket is open', () => {
    const t = setup();
    t.session.audio(new Uint8Array([2]), 'other');
    t.last().open();
    expect(t.last().written).toHaveLength(1);
  });

  it('opens a new socket at once with a fresh hello on reconnect()', () => {
    const t = setup();
    const first = t.last();
    first.open();
    first.event(READY);
    t.setHello({ mode: 'account', cheslyKey: 'ck_live_fedcba9876543210', listen: 'always', zone: 'Europe/Helsinki' });
    t.session.reconnect();
    expect(first.closed).toBe(true);
    expect(t.sockets).toHaveLength(2);
    expect(t.session.send({ t: 'drop' })).toBe(false);
    first.drop();
    first.event({ t: 'catch', kind: null });
    expect(t.events).toEqual([READY]);
    t.last().open();
    expect(t.last().messages()).toEqual([
      { t: 'hello', v: 1, mode: 'account', cheslyKey: 'ck_live_fedcba9876543210', listen: 'always', zone: 'Europe/Helsinki' },
    ]);
    expect(t.links).toEqual([true, false, true]);
    t.clock.advance(10_000);
    expect(t.sockets).toHaveLength(2);
  });

  it('reconnect() while waiting to retry opens at once and does not open a second', () => {
    const t = setup();
    t.last().open();
    t.last().drop();
    t.clock.advance(200);
    t.session.reconnect();
    expect(t.sockets).toHaveLength(2);
    t.clock.advance(10_000);
    expect(t.sockets).toHaveLength(2);
  });

  it('closes everything and comes back no more after close()', () => {
    const t = setup();
    t.last().open();
    t.last().event(READY);
    t.last().event({ t: 'renew' });
    t.session.close();
    expect(t.sockets.every((s) => s.closed)).toBe(true);
    t.sockets[0].drop();
    t.sockets[1].drop();
    t.clock.advance(10_000);
    expect(t.sockets).toHaveLength(2);
    expect(t.session.send({ t: 'drop' })).toBe(false);
    t.sockets[0].event({ t: 'catch', kind: null });
    expect(t.events).toEqual([READY]);
  });
});
