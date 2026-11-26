// The card shown when Chesly is not answering. Before any session started on the link, the wearer has asked nothing and the
// app opens a new session by itself, so the line under it says it tries again; once a session has started, the error comes
// from something he asked, and the line asks him to say it again. Through the app's own link and controller, on fakes, and
// laid out by the renderer with the lens's own measure.

import { describe, expect, it } from 'vitest';
import type { ClientMessage, ServerEvent } from '@fidget/shared';
import { createController } from '../src/controller';
import { createRenderer, pretextMeasure } from '../src/renderer';
import { screenFor } from '../src/screens';
import { openSession, type Hello, type WebSocketLike } from '../src/session';
import type { Art, Card, Page } from '../src/types';
import { fakeClock } from './fake-clock';

const LENS_AT = { now: new Date('2026-11-25T15:00:00Z'), zone: 'UTC', listen: 'always' as const, record: false };
const HELLO: Hello = { mode: 'account', cheslyKey: 'ck_live_0123456789abcdef', listen: 'always', zone: 'Europe/Helsinki' };
const READY: ServerEvent = { t: 'ready', v: 1, mode: 'account', listen: 'always', voices: 'all' };
const DOWN: ServerEvent = { t: 'error', kind: 'chesly_down' };
const STARTING: Card = { k: 'error', kind: 'chesly_down', starting: true };
const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };

/** A socket the test drives by hand: it opens and speaks only when told to. */
class FakeSocket implements WebSocketLike {
  binaryType: BinaryType = 'blob';
  readyState = 0;
  bufferedAmount = 0;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  readonly written: string[] = [];

  send(data: string | BufferSource): void {
    if (typeof data === 'string') this.written.push(data);
  }

  close(): void {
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
}

/** The app's link and controller, wired as the app wires them, over sockets the test opens by hand. */
async function app() {
  const clock = fakeClock(1_000);
  const sockets: FakeSocket[] = [];
  const cards: Card[] = [];
  const store = new Map<string, string>();
  let send: (m: ClientMessage) => boolean = () => false;
  let reconnect = () => {};
  const ctl = createController({
    set: (card) => cards.push(card), settled: () => true, redraw: () => {}, restyle: () => {}, hold: () => {},
    session: { send: (m) => send(m), reconnect: () => reconnect() },
    hear: () => {},
    store: { get: async (k) => store.get(k) ?? '', set: async (k, v) => { store.set(k, v); } },
    clock, today: () => '2026-11-25', zone: 'Europe/Helsinki', exit: () => {}, phone: () => {}, scripted: false,
  });
  await ctl.start();
  const link = openSession({
    url: 'ws://127.0.0.1:8895/session',
    hello: () => HELLO,
    socket: () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s;
    },
    clock,
    onEvent: (e) => ctl.event(e),
    onLink: (up) => ctl.link(up),
  });
  send = (m) => link.send(m);
  reconnect = () => link.reconnect();
  const under = () => screenFor(ctl.card(), LENS_AT).under.text;
  return { clock, sockets, cards, ctl, link, under, last: () => sockets[sockets.length - 1] };
}

describe('Chesly not answering', () => {
  it('before any session started: No answer, Chesly isn\'t answering, Trying again.', () => {
    const s = screenFor(STARTING, LENS_AT);
    expect([s.title.text, s.words.text, s.under.text, s.under.level]).toEqual(['No answer', "Chesly isn't answering.", 'Trying again.', 2]);
    expect(screenFor({ k: 'error', kind: 'chesly_down' }, LENS_AT).under.text).toBe('Say it again in a moment.');
  });

  it('at the app\'s start says it tries again, and the app does open a new session; after a ready, one from a question asks him to say it again', async () => {
    const a = await app();
    a.last().open();
    a.last().event(DOWN);
    expect(a.ctl.card()).toEqual(STARTING);
    expect(a.under()).toBe('Trying again.');
    a.clock.advance(2_000);                        // the link's own wait, then a new session
    expect(a.sockets).toHaveLength(2);
    a.last().open();
    a.last().event(READY);
    a.last().event(DOWN);                          // Chesly stops answering what he asked
    expect(a.ctl.card()).toEqual({ k: 'error', kind: 'chesly_down' });
    expect(a.under()).toBe('Say it again in a moment.');
  });

  it('says it tries again when the link dropped and the session it opens cannot start', async () => {
    const a = await app();
    a.last().open();
    a.last().event(READY);
    a.last().drop();
    a.clock.advance(1_000);                        // the link opens again after its wait
    a.last().open();
    a.last().event(DOWN);
    expect(a.ctl.card()).toEqual(STARTING);
    expect(a.under()).toBe('Trying again.');
  });

  it('is laid out whole on its one line by the renderer, 110 px by the lens\'s measure where the line it replaces took 216', async () => {
    const pages: Page[] = [];
    const writer = { page: async (p: Page) => void pages.push(p), text: async () => undefined, picture: async () => undefined };
    await createRenderer(writer, art, pretextMeasure).show(screenFor(STARTING, LENS_AT));
    const box = pages[0].texts.find((t) => t.name === 'under');
    const line = box?.text.split('\n').at(-1);
    expect(line).toBe('Trying again.');
    expect(pretextMeasure.width('Trying again.')).toBe(110);
    expect(pretextMeasure.width('Say it again in a moment.')).toBe(216);
  });
});
