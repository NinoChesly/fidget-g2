// The lens, for drafts put away: one that comes back after a new message's draft was sent stands for its own line, and one whose
// time ran out while it was away is said once, in one line that fits the lens.
import { describe, expect, it } from 'vitest';
import { LIFE_MS, type ClientMessage, type Person, type ServerEvent } from '@fidget/shared';
import { createController, WINDOW_MS } from '../src/controller';
import type { PhoneState } from '../src/phone';
import type { Writer } from '../src/lane';
import { createRenderer, pretextMeasure, wordsShown } from '../src/renderer';
import { motionFor, screenFor } from '../src/screens';
import { SCRIPTS } from '../src/script';
import type { Art, Card } from '../src/types';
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

describe('a draft put away whose time ran out before it could come back', () => {
  const LAPSED: Extract<ServerEvent, { t: 'lapsed' }> = { t: 'lapsed', id: 'd1', person: anna, text: PHARMACY };
  const AT = { now: new Date('2026-11-24T16:01:00Z'), zone: 'Europe/Helsinki', listen: 'always' as const, record: false };

  /** Anna's draft, put away for a question whose answer has had its time and gone, leaving the lens dark. */
  async function answered(): Promise<Lens> {
    const l = await lens();
    dictated(l, ANNA_SAID, anna, ANNA);
    l.clock.advance(50_000);
    l.c.event({ t: 'catch', kind: 'ask' });
    l.c.event({ t: 'heard', text: 'What time did Jonas say to meet?', final: true });
    l.c.event({ t: 'answer', text: 'By the station clock, today at 17:40.', person: null, source: null });
    l.c.shown();
    l.clock.advance(15_000);
    expect(l.c.card()).toEqual({ k: 'dark' });
    return l;
  }

  it('on a dark lens: one line, who it was not sent to, for the time of a card that says a draft went, then dark', async () => {
    const l = await answered();
    l.c.event(LAPSED);
    const card = l.c.card();
    expect(card).toEqual({ k: 'gone', text: PHARMACY, why: 'lapsed', person: anna });
    const screen = screenFor(card, AT);
    expect(screen.title).toMatchObject({ text: '      Dropped', mark: 'bubble', markLevel: 1 });
    expect(screen.right.text).toBe('WhatsApp');
    expect(screen.words).toMatchObject({ text: 'Not sent to Anna.', full: 'Not sent to Anna.', level: 4, pace: 0 });
    expect([screen.under.text, screen.step.text, screen.hint]).toEqual(['', '', '']);
    expect(screen).not.toHaveProperty('above');
    expect(motionFor(card)?.pose).toBe('sleep');
    l.clock.advance(LIFE_MS.gone - 1);
    expect(l.c.card()).toMatchObject({ k: 'gone', why: 'lapsed' });
    l.clock.advance(1);
    expect(l.c.card()).toEqual({ k: 'dark' });
  });

  it('today\'s trail keeps it once, as a draft not sent, with its words and the line it was written from', async () => {
    const l = await answered();
    l.c.event(LAPSED);
    expect(l.trail().filter((e) => e.kind === 'dropped')).toEqual([expect.objectContaining({ said: ANNA_SAID, who: 'Anna Virtanen', text: `Not sent to Anna: ${PHARMACY}` })]);
    l.clock.advance(LIFE_MS.gone);
    expect(l.trail().filter((e) => e.kind === 'dropped')).toHaveLength(1);
  });

  it('over an answer whose time to read is nearly over, it takes the lens', async () => {
    const l = await lens();
    dictated(l, ANNA_SAID, anna, ANNA);
    l.clock.advance(50_000);
    l.c.event({ t: 'catch', kind: 'ask' });
    l.c.event({ t: 'answer', text: 'By the station clock, today at 17:40.', person: null, source: null });
    l.c.shown();
    l.clock.advance(7_000);
    expect(l.c.card()).toMatchObject({ k: 'answer', leaving: true });
    l.c.event(LAPSED);
    expect(l.c.card()).toMatchObject({ k: 'gone', why: 'lapsed' });
  });

  it('never over a line, a draft, a held finger or a card the wearer opened: the trail keeps it all the same', async () => {
    const over: [string, (l: Lens) => void][] = [
      ['a catch', (l) => l.c.event({ t: 'catch', kind: 'tell' })],
      ['a draft', (l) => dictated(l, CAT_SAID, mia, MIA)],
      ['a held finger', (l) => l.c.input({ t: 'hold', on: true })],
      ['the home card', (l) => l.c.input({ t: 'tap' })],
      ['a message view he opened', (l) => {
        l.c.event({ t: 'catch', kind: 'ask' });
        l.c.event({ t: 'answer', text: 'By the station clock.', person: anna, source: { from: 'Anna Virtanen', network: 'whatsapp', at: '2026-11-24T15:00:00Z', text: 'By the station clock', mine: false, thread: [], hit: 0 } });
        l.c.input({ t: 'tap' });
        expect(l.c.card()).toMatchObject({ k: 'source' });
      }],
      ['an answer still written', (l) => { l.c.event({ t: 'catch', kind: 'ask' }); l.c.event({ t: 'words', text: 'By the station' }); }],
    ];
    for (const [name, put] of over) {
      const l = await answered();
      put(l);
      const before = l.c.card();
      l.c.event(LAPSED);
      expect(l.c.card(), name).toBe(before);
      expect(l.trail()[0], name).toMatchObject({ kind: 'dropped', text: `Not sent to Anna: ${PHARMACY}` });
    }
  });

  it('over an answer, the lens\'s own renderer writes it into the same page: no page of its own', async () => {
    let pages = 0;
    const writer: Writer = { page: async () => { pages++; }, text: async () => {}, picture: async () => {} };
    const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };
    const renderer = createRenderer(writer, art, pretextMeasure);
    await renderer.show(screenFor({ k: 'answer', person: null, text: 'By the station clock, today at 17:40.', source: null, done: true }, AT));
    expect(pages).toBe(1);
    await renderer.show(screenFor({ k: 'gone', text: PHARMACY, why: 'lapsed', person: anna }, AT));
    expect(pages).toBe(1);
  });

  it('its line fits one row of the words by the lens\'s own measure, for every person of the sample inbox', () => {
    for (const name of ['Mia Korhonen', 'Anna Virtanen', 'Sophia Lind', 'Jonas Berg', 'Leo Salminen', 'Sofia Marin']) {
      const screen = screenFor({ k: 'gone', text: PHARMACY, why: 'lapsed', person: { ...anna, name } }, AT);
      const words = screen.words.full;
      expect(words).toBe(`Not sent to ${name.split(' ')[0]}.`);
      expect(wordsShown(pretextMeasure, words), name).toBe(words.length);
      expect(pretextMeasure.width(words), name).toBeLessThanOrEqual(556);
    }
  });
});

describe('the script for the pictures of drafts put away', () => {
  it('sends twice with a tap, Anna\'s draft back between, then waits most of a draft\'s minute for the one line that says it was not sent', () => {
    const steps = SCRIPTS.away;
    expect(steps.filter((s) => 'tap' in s)).toHaveLength(2);
    expect(steps.flatMap((s) => ('until' in s ? [s.until] : []))).toEqual(['draft', 'draft', 'sent', 'draft', 'sent', 'dark', 'draft', 'answer', 'gone', 'dark']);
    expect(steps.find((s) => 'rest' in s && s.rest >= 40_000)).toBeDefined();
    expect(steps.every((s) => !('say' in s) || (s.heard === true && s.who === 'self'))).toBe(true);
  });
});

