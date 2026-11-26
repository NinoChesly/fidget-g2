// A promise the server drops while its card is still being written: the lens goes dark at once and keeps nothing of it. The
// server's dismiss says it is the promise's own (pledge): another line's dismiss, a whisper's whose card the promise took, leaves
// the promise card be. A promise said again and asked for comes back as the open one it repeats.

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
const DROPPED: ServerEvent = { t: 'dismiss', why: 'not_for_fidget', pledge: true };   // the promise's own
const ENDED: ServerEvent = { t: 'dismiss', why: 'not_for_fidget' };                   // another line's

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

/** The promise's events as the server sends them when it knew only after its words that it was one said again: pledging, its words, then its own dismiss. */
function droppedAfterWords(h: Awaited<ReturnType<typeof ready>>): void {
  h.c.event({ t: 'pledging', said: SAID });
  h.c.event({ t: 'words', text: 'Send Leo the de' });
  h.c.event({ t: 'words', text: TEXT });
  h.c.event(DROPPED);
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
    h.c.event(DROPPED);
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

  it('kept with no card of its own (his draft was up), its words are over too: a whisper later types on its own card', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: 'tell' });
    h.c.event({ t: 'heard', text: 'Tell Mia I am ten minutes late.', final: true });
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: 'Running ten minutes late, sorry!' });
    droppedAfterWords(h);
    expect(h.card()).toMatchObject({ k: 'draft', id: 'd1' });
    h.c.input({ t: 'down' });   // the draft is swiped away, and its card has its time
    h.clock.advance(30_000);
    h.c.event({ t: 'whisper', asked: 'How far away is the moon?' });
    h.c.event({ t: 'words', text: 'About 384,400 km.' });
    expect(h.card()).toMatchObject({ k: 'whisper', text: 'About 384,400 km.', state: 'writing' });
  });
});

describe('a promise said again and asked for', () => {
  const open: Pledge = { id: 'p0', text: 'Send Leo the deck by Friday.', mine: true, name: 'Leo', person: null, due: '2026-11-27T09:00:00+02:00', at: '2026-11-25T11:00:00+02:00', from: 'talk' };

  it('comes back whole on his card as the open one it repeats: one place on the phone, marked asked, and nothing new in today\'s trail', async () => {
    const h = await ready();
    h.c.event({ t: 'pledging', said: "I'll send Leo the deck by Friday." });
    h.c.event({ t: 'words', text: open.text });
    h.c.event({ t: 'pledge', pledge: open, quiet: true });
    h.clock.advance(60_000);
    // The server's events for "Fidget, remind me to send Leo the deck by Friday.": the open promise's words, then that promise.
    h.c.event({ t: 'pledging', said: 'Remind me to send Leo the deck by Friday.' });
    h.c.event({ t: 'words', text: open.text });
    h.c.event({ t: 'pledge', pledge: open, quiet: false });
    expect(h.card()).toMatchObject({ k: 'pledge', state: 'whole', id: 'p0', text: open.text, due: open.due, asked: true });
    expect(pledgesKept(h)).toEqual([open]);
    expect(h.phone().trail.filter((t) => t.kind === 'pledge')).toHaveLength(1);
    expect(JSON.parse(h.store.get('fidget.asked') ?? '[]')).toEqual(['p0']);
  });
});

describe('another line\'s dismiss while a promise card is written', () => {
  const pledge: Pledge = { id: 'p1', text: 'Send them the photos tonight.', mine: true, name: null, person: null, due: null, at: '2026-11-25T11:59:00+02:00', from: 'talk' };
  const HEARD = "Sure, I'll send you the photos tonight.";

  it('a whisper\'s, whose card the promise took, leaves it be: it ends whole, kept with the line it was heard in', async () => {
    const h = await ready();
    // The server's events, in its order: a friend's question whispered, the wearer's promise written over it, and the whisper's
    // writer breaking after its words, which closes the whisper.
    h.c.event({ t: 'whisper', asked: 'How far away is the moon?' });
    h.c.event({ t: 'words', text: 'It is' });
    h.c.event({ t: 'pledging', said: HEARD });
    h.c.event({ t: 'words', text: 'Send them the photos' });
    h.c.event(ENDED);
    expect(h.card()).toMatchObject({ k: 'pledge', state: 'writing' });
    h.c.event({ t: 'words', text: 'Send them the photos tonight.' });
    h.c.event({ t: 'pledge', pledge, quiet: true });
    expect(h.card()).toMatchObject({ k: 'pledge', state: 'whole', id: 'p1', text: 'Send them the photos tonight.' });
    expect(pledgesKept(h)).toEqual([pledge]);
    expect(h.phone().trail.filter((t) => t.kind === 'pledge')).toEqual([expect.objectContaining({ said: HEARD, text: 'Send them the photos tonight.' })]);
  });

  it('the same with nothing before it: a dismiss that is not the promise\'s own never closes its card', async () => {
    const h = await ready();
    h.c.event({ t: 'pledging', said: HEARD });
    h.c.event({ t: 'words', text: 'Send them the photos' });
    h.c.event(ENDED);
    h.c.event({ t: 'words', text: 'Send them the photos tonight.' });
    expect(h.card()).toMatchObject({ k: 'pledge', state: 'writing', text: 'Send them the photos tonight.' });
  });
});

describe('a dismiss that leaves a promise be', () => {
  const pledge: Pledge = { id: 'p1', text: TEXT, mine: true, name: 'Leo', person: null, due: null, at: '2026-11-25T11:59:00+02:00', from: 'talk' };

  it('a promise kept whole stays on the lens, and on the phone', async () => {
    const h = await ready();
    h.c.event({ t: 'pledging', said: SAID });
    h.c.event({ t: 'words', text: TEXT });
    h.c.event({ t: 'pledge', pledge, quiet: true });
    h.c.event(ENDED);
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
    h.c.event(DROPPED);
    expect(h.card()).toMatchObject({ k: 'pledge', state: 'forgotten' });
  });
});
