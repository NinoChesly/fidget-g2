// The lens, for a draft that comes back after a line's card took its place while her newer message, or who wrote, stood on it:
// it is the draft card again with them, and only a draft that comes back takes the lens from that card.
import { describe, expect, it } from 'vitest';
import type { ClientMessage, Person, ServerEvent } from '@fidget/shared';
import { createController, WINDOW_MS } from '../src/controller';
import type { PhoneState } from '../src/phone';
import type { Card } from '../src/types';
import { fakeClock } from './fake-clock';

const mia: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 'c-mia', others: 0 };
const leo: Person = { name: 'Leo Salminen', network: 'discord', chat: 'c-leo', others: 0 };
const DRAFT = "I'm about twenty minutes away.";
const ARE_YOU = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:20:00Z', text: 'Are you on your way?' };
const CLOSE = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T16:00:06Z', text: 'Actually they close at 7, can you make it by 6:30?' };
const SHOWN: Extract<ServerEvent, { t: 'draft' }> = { t: 'draft', id: 'd1', person: mia, text: DRAFT, answers: ARE_YOU };

async function lens() {
  const clock = fakeClock(0);
  const written: ClientMessage[] = [];
  const phones: PhoneState[] = [];
  const c = createController({
    set: (card: Card) => {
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

/** The draft to Mia with her newer message above it, then the wearer's question takes the lens and is answered. */
function newerThenAnswer(l: Awaited<ReturnType<typeof lens>>): void {
  l.c.event({ t: 'catch', kind: 'tell' });
  l.c.event({ t: 'heard', text: "Tell Mia I'm about twenty minutes away.", final: true });
  l.c.event({ t: 'person', person: mia });
  l.c.event(SHOWN);
  l.clock.advance(6_000);
  l.c.event({ ...SHOWN, newer: [CLOSE] });
  expect(l.c.card()).toMatchObject({ k: 'draft', id: 'd1', newer: [CLOSE] });
  l.clock.advance(2_000);
  l.c.event({ t: 'catch', kind: 'ask' });
  l.c.event({ t: 'heard', text: 'What time did Jonas say to meet?', final: true });
  l.c.event({ t: 'answer', text: 'By the station clock, at 17:40.', person: null, source: null });
}

describe('a draft that comes back with what stood on it', () => {
  it('her newer message is above it again, it waits for a tap, and a tap sends it', async () => {
    const l = await lens();
    newerThenAnswer(l);
    l.clock.advance(9_000);
    l.c.event({ ...SHOWN, newer: [CLOSE], age: 17_000 });
    expect(l.c.card()).toMatchObject({ k: 'draft', id: 'd1', text: DRAFT, state: 'waiting', answers: ARE_YOU, newer: [CLOSE] });
    l.c.input({ t: 'tap' });
    l.clock.advance(WINDOW_MS);
    expect(l.written).toEqual([{ t: 'send', draft: 'd1' }]);
  });

  it('the same draft shown again with no age over the answer card does not take the lens, and her message is in the trail once', async () => {
    const l = await lens();
    newerThenAnswer(l);
    l.c.event({ ...SHOWN, newer: [CLOSE] });
    expect(l.c.card()).toMatchObject({ k: 'answer' });
    l.clock.advance(9_000);
    l.c.event({ ...SHOWN, newer: [CLOSE], age: 17_000 });
    expect(l.trail().filter((t) => t.kind === 'incoming').map((t) => t.text)).toEqual([`Mia: ${CLOSE.text}`]);
  });

  it('who wrote while it waited is named on it again', async () => {
    const l = await lens();
    newerThenAnswer(l);
    l.clock.advance(9_000);
    l.c.event({ ...SHOWN, wrote: [leo], age: 17_000 });
    expect(l.c.card()).toMatchObject({ k: 'draft', id: 'd1', state: 'waiting', wrote: [leo] });
  });
});
