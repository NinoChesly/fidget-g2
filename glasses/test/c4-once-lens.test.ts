// The lens says once that a draft was not sent. The server keeps a draft 5 s past its time on the lens, so a line said then puts
// away a draft the lens may already have let go, and once that line's card has had its time the server says it lapsed. One the lens
// let go itself (its card for a draft that waited a minute, and today's entry), or whose send the server refused, is not said again;
// one it never said (it stood in its send window then, and a line took the lens from it) is said once.
import { describe, expect, it } from 'vitest';
import { DRAFT_LENS_MS, LIFE_MS, readMs, type ClientMessage, type Person, type ServerEvent } from '@fidget/shared';
import { createController, WINDOW_MS } from '../src/controller';
import type { PhoneState } from '../src/phone';
import type { Card } from '../src/types';
import { fakeClock } from './fake-clock';

const mia: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 'c-mia', others: 0 };
const jonas: Person = { name: 'Jonas Berg', network: 'whatsapp', chat: 'c-jonas', others: 0 };
const LATE = "I'm late.";
const LATE_SAID = "Tell Mia I'm late.";
const MEET = 'By the station clock, today at 17:40.';
const DRAFT: Extract<ServerEvent, { t: 'draft' }> = { t: 'draft', id: 'd1', person: mia, text: LATE };
const LAPSED: Extract<ServerEvent, { t: 'lapsed' }> = { t: 'lapsed', id: 'd1', person: mia, text: LATE };

async function lens() {
  const clock = fakeClock(0);
  const cards: Card[] = [];
  const written: ClientMessage[] = [];
  const phones: PhoneState[] = [];
  const c = createController({
    set: (card) => {
      cards.push(card);
      if (card.k === 'draft' && card.state === 'window') c.shown();
    },
    settled: () => true, redraw: () => {}, restyle: () => {}, hold: () => {},
    session: { send: (m) => { written.push(m); return true; }, reconnect: () => {} },
    hear: () => {},
    store: { get: async () => '', set: async () => {} },
    clock, today: () => '2026-11-24', zone: 'Europe/Helsinki', exit: () => {}, phone: (s) => phones.push(s), scripted: false,
  });
  await c.start();
  c.link(true);
  c.event({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' });
  clock.advance(1500);
  return { c, clock, cards, written, trail: () => phones.at(-1)?.trail ?? [] };
}

type Lens = Awaited<ReturnType<typeof lens>>;

/** A line heard and written as a draft to that person. */
function dictated(l: Lens, said: string, draft: Extract<ServerEvent, { t: 'draft' }>): void {
  l.c.event({ t: 'catch', kind: 'tell' });
  l.c.event({ t: 'heard', text: said, final: true });
  l.c.event({ t: 'person', person: draft.person });
  l.c.event(draft);
}

/** "What time did Jonas say to meet?", as the server's events bring it, and its answer read to its end. */
function askedJonas(l: Lens): void {
  l.c.event({ t: 'catch', kind: 'ask' });
  l.c.event({ t: 'heard', text: 'What time did Jonas say to meet?', final: true });
  l.c.event({ t: 'person', person: jonas });
  l.c.event({ t: 'answer', text: MEET, person: jonas, source: null });
  l.c.shown();
  l.clock.advance(readMs([MEET]));
}

const goneWhy = (l: Lens) => l.cards.flatMap((c) => (c.k === 'gone' ? [c.why] : []));
const notSent = (l: Lens) => l.trail().filter((e) => e.kind === 'dropped').map((e) => `${e.said} | ${e.text}`);

describe('a draft the lens let go at its own time, put away on the server by a line said after that', () => {
  it('a question: once its answer has had its time the server says the draft lapsed, and the lens says nothing more', async () => {
    const l = await lens();
    dictated(l, LATE_SAID, DRAFT);
    l.clock.advance(DRAFT_LENS_MS);
    expect(l.c.card()).toMatchObject({ k: 'gone', why: 'expired', text: LATE });
    l.clock.advance(1_000);
    askedJonas(l);
    expect(l.c.card()).toEqual({ k: 'dark' });
    l.c.event(LAPSED);
    expect(l.c.card()).toEqual({ k: 'dark' });
    expect(goneWhy(l)).toEqual(['expired']);
    expect(notSent(l)).toEqual([`${LATE_SAID} | Not sent to Mia: ${LATE}`]);
  });

  it('the same words dictated again and sent: after the sent card nothing more, and today keeps the first not sent once', async () => {
    const l = await lens();
    dictated(l, LATE_SAID, DRAFT);
    l.clock.advance(DRAFT_LENS_MS + 1_000);
    dictated(l, LATE_SAID, { ...DRAFT, id: 'd2' });
    l.c.input({ t: 'tap' });
    l.clock.advance(WINDOW_MS);
    expect(l.written.at(-1)).toEqual({ t: 'send', draft: 'd2' });
    l.c.event({ t: 'sending', id: 'd2' });
    l.c.event({ t: 'sent', id: 'd2', at: '2026-11-24T16:01:00Z', sample: true });
    l.clock.advance(LIFE_MS.sent);
    l.c.event(LAPSED);
    expect(l.c.card()).toEqual({ k: 'dark' });
    expect(goneWhy(l)).toEqual(['expired']);
    expect(l.trail().map((e) => `${e.kind}: ${e.text}`)).toEqual([`sent: Sent to Mia: ${LATE}`, `dropped: Not sent to Mia: ${LATE}`]);
  });
});

describe('a draft whose send the server refused, since a line had just taken it off the lens', () => {
  it('is kept in today\'s trail as not sent, and is not said again when the server says it lapsed', async () => {
    const l = await lens();
    dictated(l, LATE_SAID, DRAFT);
    l.clock.advance(45_000);
    l.c.input({ t: 'tap' });
    l.clock.advance(WINDOW_MS);
    expect(l.written.at(-1)).toEqual({ t: 'send', draft: 'd1' });
    l.c.event({ t: 'catch', kind: 'ask' });
    l.c.event({ t: 'dismiss', why: 'dropped' });
    expect(notSent(l)).toEqual([`${LATE_SAID} | Not sent to Mia: ${LATE}`]);
    l.c.event({ t: 'heard', text: 'What time did Jonas say to meet?', final: true });
    l.c.event({ t: 'person', person: jonas });
    l.c.event({ t: 'answer', text: MEET, person: jonas, source: null });
    l.c.shown();
    l.clock.advance(readMs([MEET]));
    l.c.event(LAPSED);
    expect(l.c.card()).toEqual({ k: 'dark' });
    expect(goneWhy(l)).toEqual([]);
    expect(notSent(l)).toHaveLength(1);
  });
});

describe('a draft the lens never said was not sent', () => {
  it('in its send window when its time on the lens ran out, then taken off the lens by a line: the server\'s word is said once', async () => {
    const l = await lens();
    dictated(l, LATE_SAID, DRAFT);
    l.clock.advance(DRAFT_LENS_MS - 1_000);
    l.c.input({ t: 'tap' });
    l.clock.advance(1_500);
    expect(l.c.card()).toMatchObject({ k: 'draft', id: 'd1', state: 'window' });
    askedJonas(l);
    expect(l.written.filter((m) => m.t === 'send')).toEqual([]);
    expect(goneWhy(l)).toEqual([]);
    expect(notSent(l)).toEqual([]);
    l.c.event(LAPSED);
    expect(l.c.card()).toEqual({ k: 'gone', text: LATE, why: 'lapsed', person: mia });
    expect(notSent(l)).toEqual([`${LATE_SAID} | Not sent to Mia: ${LATE}`]);
  });
});
