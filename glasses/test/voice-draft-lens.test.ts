// The lens, for a draft that comes back after a line's card took its place: the rest of its time, and the line it stands for.
import { describe, expect, it } from 'vitest';
import type { ClientMessage, Person, ServerEvent } from '@fidget/shared';
import { createController, WINDOW_MS } from '../src/controller';
import type { PhoneState } from '../src/phone';
import type { Card } from '../src/types';
import { fakeClock } from './fake-clock';

const mia: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 'c-mia', others: 0 };
const DRAFT = "I'm ten minutes late.";
const ARE_YOU = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:20:00Z', text: 'Are you on your way?' };
const SHOWN: Extract<ServerEvent, { t: 'draft' }> = { t: 'draft', id: 'd1', person: mia, text: DRAFT, answers: ARE_YOU };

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
  return { c, clock, written, trail: () => phones.at(-1)?.trail ?? [] };
}

/** The draft written from "Tell Mia ...", then the wearer's question takes the lens and is answered. */
function draftThenAnswer(l: Awaited<ReturnType<typeof lens>>): void {
  l.c.event({ t: 'catch', kind: 'tell' });
  l.c.event({ t: 'heard', text: "Tell Mia I'm ten minutes late.", final: true });
  l.c.event({ t: 'person', person: mia });
  l.c.event(SHOWN);
  l.clock.advance(5_000);
  l.c.event({ t: 'catch', kind: 'ask' });
  l.c.event({ t: 'heard', text: 'What time did Jonas say to meet?', final: true });
  l.c.event({ t: 'answer', text: 'By the station clock, today at 17:40.', person: null, source: null });
}

describe('a draft that comes back', () => {
  it('is the draft card as first shown, with the message it answers, waiting for a tap', async () => {
    const l = await lens();
    draftThenAnswer(l);
    l.clock.advance(10_000);
    l.c.event({ ...SHOWN, age: 15_000 });
    expect(l.c.card()).toMatchObject({ k: 'draft', id: 'd1', text: DRAFT, state: 'waiting', answers: ARE_YOU });
  });

  it('waits only for the rest of its time: it is gone 55 s after it was first shown, not 55 s after it came back', async () => {
    const l = await lens();
    draftThenAnswer(l);
    l.clock.advance(10_000);
    l.c.event({ ...SHOWN, age: 15_000 });
    l.clock.advance(55_000 - 15_000 - 1);
    expect(l.c.card()).toMatchObject({ k: 'draft', state: 'waiting' });
    l.clock.advance(1);
    expect(l.c.card()).toMatchObject({ k: 'gone', why: 'expired', text: DRAFT });
    expect(l.written).toEqual([]);
  });

  it('sent, today\'s trail keeps the line it was written from, not the question that took its place', async () => {
    const l = await lens();
    draftThenAnswer(l);
    l.clock.advance(10_000);
    l.c.event({ ...SHOWN, age: 15_000 });
    l.c.input({ t: 'tap' });
    l.clock.advance(WINDOW_MS);
    expect(l.written).toEqual([{ t: 'send', draft: 'd1' }]);
    l.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T16:00:30Z', sample: true });
    expect(l.trail()[0]).toMatchObject({ kind: 'sent', said: "Tell Mia I'm ten minutes late.", text: `Sent to Mia: ${DRAFT}` });
  });

  it('a draft shown for the first time still waits its whole 55 s', async () => {
    const l = await lens();
    l.c.event({ t: 'catch', kind: 'tell' });
    l.c.event({ t: 'person', person: mia });
    l.c.event(SHOWN);
    l.clock.advance(54_999);
    expect(l.c.card()).toMatchObject({ k: 'draft', state: 'waiting' });
    l.clock.advance(1);
    expect(l.c.card()).toMatchObject({ k: 'gone', why: 'expired' });
  });
});
