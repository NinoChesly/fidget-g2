// The app on the sample inbox: the glasses' controller wired to its link, as glasses/src/main.ts wires them, over sockets the
// test drives by hand and a clock that moves only when the test says. Built from the glasses tests' own fakes. No network.
import type { ClientMessage, ServerEvent } from '@fidget/shared';
import { createController } from '../src/controller';
import type { PhoneState } from '../src/phone';
import { screenFor } from '../src/screens';
import { openSession, type Session, type WebSocketLike } from '../src/session';
import type { Clock } from '../src/clock';
import type { Card } from '../src/types';
import { fakeClock } from './fake-clock';

export class FakeSocket implements WebSocketLike {
  binaryType: BinaryType = 'blob';
  readyState = 0;
  bufferedAmount = 0;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  readonly written: (string | Uint8Array)[] = [];
  closed = false;
  answers = true;   // the server answers the app's pings, as a live one does
  send(data: string | BufferSource): void {
    if (this.readyState !== 1) throw new Error('send on a socket that is not open');
    this.written.push(typeof data === 'string' ? data : new Uint8Array(data as ArrayBuffer));
    if (this.answers && data === '{"t":"ping"}') this.event({ t: 'pong' });
  }
  close(): void { this.closed = true; this.readyState = 3; }
  open(): void { this.readyState = 1; this.onopen?.(new Event('open')); }
  event(e: ServerEvent): void { this.onmessage?.({ data: JSON.stringify(e) } as MessageEvent); }
  /** The socket fails, as a dropped link does. */
  drop(): void { this.readyState = 3; this.onerror?.(new Event('error')); this.onclose?.({ code: 1006 } as CloseEvent); }
  /** The server closes the socket from its side. */
  shut(): void { this.readyState = 3; this.onclose?.({ code: 1000 } as CloseEvent); }
  messages(): ClientMessage[] { return this.written.filter((w): w is string => typeof w === 'string').map((w) => JSON.parse(w) as ClientMessage); }
}

export const READY: ServerEvent = { t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' };
export const MIA = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 };

/** The app on the sample inbox, on a clock that moves only when told. onSocket: called with each socket the link opens, at once. */
export function app(onSocket: (s: FakeSocket) => void = () => {}) {
  return appOn(onSocket, fakeClock(Date.parse('2026-11-24T16:00:00Z')));
}

/** The app on the sample inbox, on the clock given. */
export async function appOn<C extends Clock>(onSocket: (s: FakeSocket) => void, clock: C) {
  const sockets: FakeSocket[] = [];
  const phones: PhoneState[] = [];
  const cards: Card[] = [];
  const links: boolean[] = [];
  const store = new Map<string, string>();
  let session: Session | null = null;
  const c = createController({
    set: (card) => { cards.push(card); }, settled: () => true, redraw: () => {}, restyle: () => {}, hold: () => {},
    session: { send: (m) => session?.send(m) ?? false, reconnect: () => session?.reconnect() },
    hear: () => {},
    store: { get: async (k) => store.get(k) ?? '', set: async (k, v) => { store.set(k, v); } },
    clock, today: () => '2026-11-24', zone: 'Europe/Helsinki', exit: () => {}, phone: (s) => phones.push({ ...s }), scripted: false,
  });
  await c.start();
  session = openSession({
    url: 'wss://fidget.example/session',
    hello: c.hello,
    socket: () => { const s = new FakeSocket(); sockets.push(s); onSocket(s); return s; },
    clock,
    onEvent: (e) => c.event(e),
    onLink: (up) => { links.push(up); c.link(up); },
  });
  /** The words of the card that is up, as the lens shows them: title, words, the line under them. */
  const lens = () => {
    const card = c.card();
    if (card.k === 'dark') return ['(dark)'];
    const s = screenFor(card, { now: new Date(clock.now()), zone: 'Europe/Helsinki', listen: 'always', record: false });
    return [s.title.text.trim(), s.words.full, s.under.text].filter((x) => x !== '');
  };
  return { c, clock, sockets, cards, links, lens, session: session as Session, status: () => phones.at(-1)!.status, last: () => sockets[sockets.length - 1] };
}
