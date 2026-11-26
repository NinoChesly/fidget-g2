// On the lens: after a message meant for two people is sent to the first, the same words come for the second as a draft that
// waits, and go only by its own tap.
import { describe, expect, it } from 'vitest';
import type { ClientMessage, Person, ServerEvent } from '@fidget/shared';
import { createController, WINDOW_MS } from '../src/controller';
import type { Card } from '../src/types';
import { fakeClock } from './fake-clock';

const jonas: Person = { name: 'Jonas Berg', network: 'telegram', chat: 's_jonas', others: 0 };
const leo: Person = { name: 'Leo Salminen', network: 'discord', chat: 's_leo', others: 0 };
const LATE = "I'm running late.";

function lens() {
  const clock = fakeClock(0);
  const cards: Card[] = [];
  const written: ClientMessage[] = [];
  const store = new Map<string, string>();
  const c = createController({
    set: (card) => {
      cards.push(card);
      if (card.k === 'draft' && card.state === 'window') c.shown();
    },
    settled: () => true,
    redraw: () => {},
    restyle: () => {},
    hold: () => {},
    session: { send: (m) => { written.push(m); return true; }, reconnect: () => {} },
    hear: () => {},
    store: { get: async (k) => store.get(k) ?? '', set: async (k, v) => { store.set(k, v); } },
    clock,
    today: () => '2026-11-24',
    zone: 'Europe/Helsinki',
    exit: () => {},
    phone: () => {},
    scripted: false,
  });
  return { c, clock, cards, sends: () => written.filter((m) => m.t === 'send') };
}

describe('the same words for the second person, on the lens', () => {
  it('shows "Sent to Jonas", then the draft to Leo waiting, which a tap sends', async () => {
    const l = lens();
    await l.c.start();
    l.c.link(true);
    l.c.event({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' } satisfies ServerEvent);
    l.clock.advance(1500);
    l.c.event({ t: 'catch', kind: 'tell' });
    l.c.event({ t: 'heard', text: "Tell Jonas and Leo I'm running late.", final: true });
    l.c.event({ t: 'person', person: jonas });
    l.c.event({ t: 'words', text: LATE });
    l.c.event({ t: 'draft', id: 'd1', person: jonas, text: LATE });
    l.c.input({ t: 'tap' });
    l.clock.advance(WINDOW_MS);
    expect(l.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
    l.c.event({ t: 'sending', id: 'd1' });
    l.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T12:00:00Z', sample: true });
    expect(l.c.card()).toMatchObject({ k: 'sent', person: jonas, text: LATE });
    l.clock.advance(2500);
    l.c.event({ t: 'draft', id: 'd2', person: leo, text: LATE });
    expect(l.c.card()).toMatchObject({ k: 'draft', id: 'd2', person: leo, text: LATE, state: 'waiting' });
    // Untouched, it only waits.
    l.clock.advance(10_000);
    expect(l.sends()).toHaveLength(1);
    l.c.input({ t: 'tap' });
    l.clock.advance(WINDOW_MS);
    expect(l.sends()).toEqual([{ t: 'send', draft: 'd1' }, { t: 'send', draft: 'd2' }]);
  });

  it('a swipe down drops it, and nothing more is sent', async () => {
    const l = lens();
    await l.c.start();
    l.c.link(true);
    l.c.event({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' });
    l.clock.advance(1500);
    l.c.event({ t: 'draft', id: 'd2', person: leo, text: LATE });
    l.c.input({ t: 'down' });
    expect(l.c.card()).toMatchObject({ k: 'gone', why: 'dropped', text: LATE });
    l.clock.advance(10_000);
    expect(l.sends()).toEqual([]);
  });
});
