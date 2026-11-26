// The lens, for drafts put away: one that comes back after a new message's draft was sent stands for its own line.
import { describe, expect, it } from 'vitest';
import type { ClientMessage, Person, ServerEvent } from '@fidget/shared';
import { createController, WINDOW_MS } from '../src/controller';
import type { PhoneState } from '../src/phone';
import type { Card } from '../src/types';
import { fakeClock } from './fake-clock';

const anna: Person = { name: 'Anna Virtanen', network: 'whatsapp', chat: 'c-anna', others: 0 };
const mia: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 'c-mia', others: 0 };
const PHARMACY = "I'm at the pharmacy.";
const CAT = 'Can you feed the cat tonight?';
const ANNA_SAID = "Tell Anna I'm at the pharmacy.";
const CAT_SAID = 'Ask Mia if she can feed the cat tonight.';
const ANNA: Extract<ServerEvent, { t: 'draft' }> = { t: 'draft', id: 'd1', person: anna, text: PHARMACY };
const MIA: Extract<ServerEvent, { t: 'draft' }> = { t: 'draft', id: 'd2', person: mia, text: CAT };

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
function dictated(l: Lens, said: string, person: Person, draft: Extract<ServerEvent, { t: 'draft' }>): void {
  l.c.event({ t: 'catch', kind: 'tell' });
  l.c.event({ t: 'heard', text: said, final: true });
  l.c.event({ t: 'person', person });
  l.c.event(draft);
}

/** A tap on the draft that waits, its window, and the server's word that it went. */
function tapSent(l: Lens, id: string): void {
  l.c.input({ t: 'tap' });
  l.clock.advance(WINDOW_MS);
  expect(l.written.at(-1)).toEqual({ t: 'send', draft: id });
  l.c.event({ t: 'sending', id });
  l.c.event({ t: 'sent', id, at: '2026-11-24T16:00:30Z', sample: true });
}

describe('a draft put away behind a new message\'s draft', () => {
  it('comes back as a draft card once that one was sent, and sent in turn, today\'s trail keeps each with its own line', async () => {
    const l = await lens();
    dictated(l, ANNA_SAID, anna, ANNA);
    l.clock.advance(4_000);
    dictated(l, CAT_SAID, mia, MIA);
    tapSent(l, 'd2');
    l.clock.advance(2_500);
    l.c.event({ ...ANNA, age: 4_000 + WINDOW_MS + 2_500 });
    expect(l.c.card()).toMatchObject({ k: 'draft', id: 'd1', text: PHARMACY, state: 'waiting' });
    tapSent(l, 'd1');
    expect(l.trail().slice(0, 2)).toMatchObject([
      { kind: 'sent', said: ANNA_SAID, text: `Sent to Anna: ${PHARMACY}` },
      { kind: 'sent', said: CAT_SAID, text: `Sent to Mia: ${CAT}` },
    ]);
  });

  it('comes back once that one was dropped, and waits for the rest of its own time only', async () => {
    const l = await lens();
    dictated(l, ANNA_SAID, anna, ANNA);
    l.clock.advance(4_000);
    dictated(l, CAT_SAID, mia, MIA);
    l.c.input({ t: 'down' });
    expect(l.written.at(-1)).toEqual({ t: 'drop' });
    l.clock.advance(2_300);
    l.c.event({ ...ANNA, age: 4_000 + 2_300 });
    expect(l.c.card()).toMatchObject({ k: 'draft', id: 'd1', state: 'waiting' });
    l.clock.advance(55_000 - 4_000 - 2_300 - 1);
    expect(l.c.card()).toMatchObject({ k: 'draft', id: 'd1', state: 'waiting' });
    l.clock.advance(1);
    expect(l.c.card()).toMatchObject({ k: 'gone', why: 'expired', text: PHARMACY });
    expect(l.trail()[0]).toMatchObject({ kind: 'dropped', said: ANNA_SAID, text: `Not sent to Anna: ${PHARMACY}` });
  });
});
