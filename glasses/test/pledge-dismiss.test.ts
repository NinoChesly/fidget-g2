// A promise the server drops while its card is still being written: the lens goes dark at once and keeps nothing of it.

import { describe, expect, it } from 'vitest';
import type { ClientMessage, Person, Pledge, ServerEvent } from '@fidget/shared';
import { createController } from '../src/controller';
import type { PhoneState } from '../src/phone';
import type { Card } from '../src/types';
import { fakeClock } from './fake-clock';

// Invented people, as in the sample inbox.
const mia: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 'c-mia', others: 0 };
const READY: ServerEvent = { t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' };
const NOON = Date.parse('2026-11-25T12:00:00+02:00');   // a Wednesday in Helsinki, the harness's zone
const SAID = 'Right, the deck goes to Leo before Friday then.';
const TEXT = 'Send Leo the deck before Friday.';

function harness() {
  const clock = fakeClock(NOON);
  const cards: Card[] = [];
  const written: ClientMessage[] = [];
  const phones: PhoneState[] = [];
  const store = new Map<string, string>();
  const c = createController({
    set: (card) => { cards.push(card); },
    settled: () => true,
    redraw: () => {},
    restyle: () => {},
    hold: () => {},
    session: { send: (m) => { written.push(m); return true; }, reconnect: () => {} },
    hear: () => {},
    store: { get: async (k) => store.get(k) ?? '', set: async (k, v) => { store.set(k, v); } },
    clock,
    today: () => '2026-11-25',
    zone: 'Europe/Helsinki',
    exit: () => {},
    phone: (s) => phones.push({ ...s }),
    scripted: false,
  });
  return { c, clock, cards, written, store, card: () => c.card(), phone: () => phones.at(-1)! };
}

/** Started, the link up and the server ready, and a moment later: a dark lens. */
async function ready() {
  const h = harness();
  await h.c.start();
  h.c.link(true);
  h.c.event(READY);
  h.clock.advance(1500);
  return h;
}

/** The promise's events as the server sent them before it knew it was one said again: pledging, its words, then dismiss. */
function droppedAfterWords(h: Awaited<ReturnType<typeof ready>>): void {
  h.c.event({ t: 'pledging', said: SAID });
  h.c.event({ t: 'words', text: 'Send Leo the de' });
  h.c.event({ t: 'words', text: TEXT });
  h.c.event({ t: 'dismiss', why: 'not_for_fidget' });
}

const pledgesKept = (h: Awaited<ReturnType<typeof ready>>) => h.phone().pledges;
const trailKinds = (h: Awaited<ReturnType<typeof ready>>) => h.phone().trail.map((t) => t.kind);

describe('a promise dropped while its card is written', () => {
  it('goes dark at once, stays dark, and nothing of it is kept on the phone, in the store or in today\'s trail', async () => {
    const h = await ready();
    h.c.event({ t: 'pledging', said: SAID });
    h.c.event({ t: 'words', text: 'Send Leo the de' });
    h.c.event({ t: 'words', text: TEXT });
    expect(h.card()).toMatchObject({ k: 'pledge', state: 'writing', text: TEXT });
    h.c.event({ t: 'dismiss', why: 'not_for_fidget' });
    expect(h.card()).toEqual({ k: 'dark' });
    for (const ms of [2000, 5800, 400]) {
      h.clock.advance(ms);
      expect(h.card()).toEqual({ k: 'dark' });
    }
    expect(pledgesKept(h)).toEqual([]);
    expect(trailKinds(h)).not.toContain('pledge');
    expect(h.store.get('fidget.pledges') ?? '[]').toBe('[]');
    expect(h.written.some((m) => m.t === 'pledges')).toBe(false);
  });

  it('goes dark the same way over the whisper it took the place of', async () => {
    const h = await ready();
    h.c.event({ t: 'whisper', asked: 'How far away is the moon?' });
    h.c.event({ t: 'words', text: 'About' });
    droppedAfterWords(h);
    expect(h.card()).toEqual({ k: 'dark' });
    expect(pledgesKept(h)).toEqual([]);
  });

  it('leaves the words after it to the next line: a whisper that follows types on its own card', async () => {
    const h = await ready();
    droppedAfterWords(h);
    h.c.event({ t: 'whisper', asked: 'How far away is the moon?' });
    h.c.event({ t: 'words', text: 'About 384,400 km.' });
    expect(h.card()).toMatchObject({ k: 'whisper', text: 'About 384,400 km.', state: 'writing' });
  });
});

describe('a dismiss that leaves a promise be', () => {
  const pledge: Pledge = { id: 'p1', text: TEXT, mine: true, name: 'Leo', person: null, due: null, at: '2026-11-25T11:59:00+02:00', from: 'talk' };

  it('a promise kept whole stays on the lens, and on the phone', async () => {
    const h = await ready();
    h.c.event({ t: 'pledging', said: SAID });
    h.c.event({ t: 'words', text: TEXT });
    h.c.event({ t: 'pledge', pledge, quiet: true });
    h.c.event({ t: 'dismiss', why: 'not_for_fidget' });
    expect(h.card()).toMatchObject({ k: 'pledge', state: 'whole', id: 'p1' });
    expect(pledgesKept(h)).toEqual([pledge]);
  });

  it('one being kept with no card leaves the card that is up', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: 'tell' });
    h.c.event({ t: 'heard', text: 'Tell Mia I am ten minutes late.', final: true });
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: 'Running ten minutes late, sorry!' });
    const draft = h.card();
    droppedAfterWords(h);
    expect(h.card()).toBe(draft);
  });

  it('one swiped away while it was written shows that it is forgotten for its time', async () => {
    const h = await ready();
    h.c.event({ t: 'pledging', said: SAID });
    h.c.event({ t: 'words', text: TEXT });
    h.c.input({ t: 'down' });
    h.c.event({ t: 'dismiss', why: 'not_for_fidget' });
    expect(h.card()).toMatchObject({ k: 'pledge', state: 'forgotten' });
  });
});
