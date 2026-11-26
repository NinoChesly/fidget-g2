// The lens around a new message and the reply ready for it: the wearer's answer to it keeps it on the card with no new page.

import { describe, expect, it } from 'vitest';
import type { Bubble, ClientMessage, Person, ServerEvent } from '@fidget/shared';
import { createController } from '../src/controller';
import { createRenderer, pretextMeasure } from '../src/renderer';
import { screenFor } from '../src/screens';
import type { Art, Card, Dim, Level, PoseName } from '../src/types';
import type { Writer } from '../src/lane';
import type { PhoneState } from '../src/phone';
import { fakeClock } from './fake-clock';

// Invented people and messages, as in the sample inbox.
const mia: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 'c-mia', others: 0 };
const READY: ServerEvent = { t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' };
const ARE_YOU: Bubble = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:20:00Z', text: 'Are you on your way?' };
const OKAY: Bubble = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:31:00Z', text: 'Okay, see you soon!' };
const ANSWER = 'On my way, see you in ten!';
const AT = { now: new Date('2026-11-24T14:32:00Z'), zone: 'UTC', listen: 'always' as const, record: false };

function harness() {
  const clock = fakeClock(0);
  const cards: Card[] = [];
  const written: ClientMessage[] = [];
  const store = new Map<string, string>();
  const phones: PhoneState[] = [];
  // The lens shows a send window's line at once: its two seconds run from there.
  const c: ReturnType<typeof createController> = createController({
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
    phone: (state) => phones.push(state),
    scripted: false,
  });
  return { c, clock, cards, written, card: () => c.card(), sends: () => written.filter((m) => m.t === 'send'), trail: () => phones.at(-1)?.trail ?? [] };
}

async function ready() {
  const h = harness();
  await h.c.start();
  h.c.link(true);
  h.c.event(READY);
  h.clock.advance(1500);
  return h;
}

const bytes = (s: string) => new TextEncoder().encode(s);
const art: Art = {
  frames: () => 2,
  pose: (pose: PoseName, frame: number, dim: Dim) => bytes(`pose ${pose} ${frame} ${dim}`),
  mark: (mark, level: Level) => bytes(`mark ${mark} ${level}`),
  meter: (frame) => bytes(`meter ${frame}`),
  blank: (box) => bytes(`blank ${box}`),
};

/** How many pages the lens's own renderer writes for these cards, shown one after another, by the lens's own measure. */
async function pagesFor(cards: Card[]): Promise<number> {
  let pages = 0;
  const writer: Writer = { page: async () => { pages++; }, text: async () => {}, picture: async () => {} };
  const renderer = createRenderer(writer, art, pretextMeasure);
  for (const card of cards) await renderer.show(screenFor(card, AT));
  return pages;
}

/** What a card shows above its words: the messages of theirs it answers. */
const above = (c: Card) => (c.k === 'draft' ? { answers: c.answers, more: c.more } : c.k === 'catch' ? { answers: c.reply?.message, more: c.reply?.more } : null);

/** The wearer answers the new message on the lens out loud, and the server writes his answer to her, naming also an older one it answers. */
function answerHer(h: Awaited<ReturnType<typeof ready>>): void {
  h.c.event({ t: 'catch', kind: 'tell' });
  h.c.event({ t: 'heard', text: ANSWER, final: true });
  h.c.event({ t: 'person', person: mia });
  h.c.event({ t: 'step', step: 'writing' });
  h.c.event({ t: 'replying', person: mia, message: OKAY, more: [ARE_YOU] });
  h.c.event({ t: 'words', text: 'On my way' });
  h.c.event({ t: 'words', text: ANSWER });
  h.c.event({ t: 'draft', id: 'd1', person: mia, text: ANSWER, answers: OKAY, more: [ARE_YOU] });
}

describe('the wearer\'s answer to the new message on the lens', () => {
  it('in the tour: her message stays alone above his words from the catch to the waiting draft, on one page', async () => {
    const h = await ready();
    h.c.tour(true);
    h.c.event({ t: 'incoming', person: mia, message: OKAY, gist: null });
    expect(h.card()).not.toHaveProperty('suggest');   // the tour's new message is the chat look, a page of its own
    const from = h.cards.length;
    answerHer(h);
    const shown = h.cards.slice(from);
    expect(shown.map(above)).toEqual(shown.map(() => ({ answers: OKAY, more: undefined })));
    expect(h.card()).toMatchObject({ k: 'draft', id: 'd1', state: 'waiting', answers: OKAY });
    expect(h.card()).not.toHaveProperty('more');
    // the catch is the one page: the draft being written and the waiting draft are writes on it
    expect(await pagesFor(shown)).toBe(1);
  });

  it('outside the tour, over a long message with its gist, the same', async () => {
    const h = await ready();
    h.c.event({ t: 'incoming', person: mia, message: OKAY, gist: 'She will see you soon.' });
    const from = h.cards.length;
    answerHer(h);
    const shown = h.cards.slice(from);
    expect(shown.map(above)).toEqual(shown.map(() => ({ answers: OKAY, more: undefined })));
    expect(await pagesFor(shown)).toBe(1);
  });

  it('the messages the server names go above when its newest is another one, as before', async () => {
    const h = await ready();
    h.c.tour(true);
    h.c.event({ t: 'incoming', person: mia, message: OKAY, gist: null });
    h.c.event({ t: 'catch', kind: 'tell' });
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'replying', person: mia, message: ARE_YOU });
    expect(h.card()).toMatchObject({ k: 'catch', reply: { message: ARE_YOU } });
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: ANSWER, answers: ARE_YOU });
    expect(h.card()).toMatchObject({ k: 'draft', answers: ARE_YOU });
  });

  it('a line the wearer asked for with no new message on the lens shows every message the server names', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: 'tell' });
    h.c.event({ t: 'heard', text: 'Reply to Mia.', final: true });
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'replying', person: mia, message: OKAY, more: [ARE_YOU] });
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: ANSWER, answers: OKAY, more: [ARE_YOU], suggested: true });
    expect(h.card()).toMatchObject({ k: 'draft', answers: OKAY, more: [ARE_YOU] });
  });
});

const TABLE: Bubble = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:28:00Z', text: 'I got us the table by the window.' };
const INCOMING: ServerEvent = { t: 'incoming', person: mia, message: TABLE, gist: null };
const CLOSE: ServerEvent = { t: 'dismiss', why: 'not_for_fidget' };
const SUGGESTION = 'Perfect, see you there!';

describe('a reply he suggests that comes to nothing', () => {
  it('a look that found nothing: the line that said whose chat he looked in goes, and her card stays for its time', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.shown();
    h.c.event({ t: 'step', step: 'looking', name: 'Sophia Lind' });
    expect(h.card()).toMatchObject({ k: 'incoming', looking: 'Sophia Lind' });
    h.c.event(CLOSE);
    expect(h.card()).toEqual({ k: 'incoming', person: mia, message: TABLE, gist: null, suggest: true });
    // its time to read runs as it did: the close did not start it again
    h.clock.advance(8_100);
    expect(h.card().k).toBe('dark');
  });

  it('its reply look being written turns back into her message card while her time to read lasts, and goes dark after', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.shown();
    h.c.event({ t: 'replying', person: mia, message: TABLE });
    expect(h.card()).toMatchObject({ k: 'draft', state: 'writing', arrived: true });
    h.clock.advance(2_000);
    h.c.event(CLOSE);
    expect(h.card()).toEqual({ k: 'incoming', person: mia, message: TABLE, gist: null, suggest: true });
    expect(h.trail()).toHaveLength(1);   // the same new message: no second line in today's trail
    h.clock.advance(6_100);
    expect(h.card().k).toBe('dark');

    const late = await ready();
    late.c.event(INCOMING);
    late.c.shown();
    late.c.event({ t: 'replying', person: mia, message: TABLE });
    late.clock.advance(7_000);   // still written: its words keep it up past her card's time
    late.c.event({ t: 'words', text: 'Perfect' });
    late.clock.advance(2_000);
    late.c.event(CLOSE);
    expect(late.card().k).toBe('dark');
  });

  it('a look over a draft being written takes off the words it showed before it: the message comes after its looks', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.event({ t: 'replying', person: mia, message: TABLE });
    h.c.event({ t: 'words', text: 'Message 10 asks about the ferry; look in Sophia Lind chat.' });
    h.c.event({ t: 'step', step: 'looking', name: 'Sophia Lind' });
    expect(h.card()).toMatchObject({ k: 'draft', state: 'writing', text: '', looking: 'Sophia Lind' });
    h.c.event({ t: 'words', text: SUGGESTION });
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: SUGGESTION, answers: TABLE, suggested: true, arrived: true });
    expect(h.card()).toMatchObject({ k: 'draft', state: 'waiting', text: SUGGESTION });
  });

  it('a close leaves be what is no reply of his: a waiting draft, an answer, a catch the lens put up for a press', async () => {
    const w = await ready();
    w.c.event(INCOMING);
    w.c.event({ t: 'draft', id: 'd1', person: mia, text: SUGGESTION, answers: TABLE, suggested: true, arrived: true });
    w.c.event(CLOSE);
    expect(w.card()).toMatchObject({ k: 'draft', state: 'waiting' });
    // a press over her card while his reply looks: the press's own catch is up, and stays
    const p = await ready();
    p.c.event(INCOMING);
    p.c.event({ t: 'step', step: 'looking', name: 'Sophia Lind' });
    p.c.input({ t: 'hold', on: true });
    expect(p.card()).toMatchObject({ k: 'catch', kind: null });
    p.c.event(CLOSE);
    expect(p.card()).toMatchObject({ k: 'catch', kind: null });
    // once the server speaks of the press's line, its close ends it as before
    p.c.event({ t: 'catch', kind: null });
    p.c.event(CLOSE);
    expect(p.card().k).toBe('dark');
  });
});

const leo: Person = { name: 'Leo Salminen', network: 'discord', chat: 'c-leo', others: 0 };
const LEO_MSG: Bubble = { from: 'Leo Salminen', mine: false, at: '2026-11-24T14:25:00Z', text: 'Where are you meeting Jonas before the match?' };
const ARRIVED: ServerEvent = { t: 'draft', id: 'd1', person: mia, text: SUGGESTION, answers: TABLE, suggested: true, arrived: true };

describe('a reply he suggests that the lens never shows', () => {
  it('tells the server so, with its id, and shows nothing: over a dark lens, another chat\'s card, or the wearer\'s own catch', async () => {
    const dark = await ready();
    dark.c.event(INCOMING);
    dark.c.shown();
    dark.clock.advance(9_000);   // her card has had its time
    expect(dark.card().k).toBe('dark');
    dark.c.event(ARRIVED);
    expect(dark.card().k).toBe('dark');
    const other = await ready();
    other.c.event({ t: 'incoming', person: leo, message: LEO_MSG, gist: null });
    other.c.event(ARRIVED);
    expect(other.card()).toMatchObject({ k: 'incoming', person: leo });
    const line = await ready();
    line.c.event(INCOMING);
    line.c.input({ t: 'hold', on: true });
    line.c.event(ARRIVED);
    expect(line.card().k).toBe('catch');
    for (const h of [dark, other, line]) {
      expect(h.written.filter((m) => m.t === 'unseen')).toEqual([{ t: 'unseen', draft: 'd1' }]);
      h.clock.advance(70_000);
      expect(h.sends()).toEqual([]);
    }
  });

  it('over her card, or its own reply look, it shows, and nothing is said of it', async () => {
    for (const replying of [false, true]) {
      const h = await ready();
      h.c.event(INCOMING);
      if (replying) h.c.event({ t: 'replying', person: mia, message: TABLE });
      h.c.event(ARRIVED);
      expect(h.card()).toMatchObject({ k: 'draft', id: 'd1', state: 'waiting', arrived: true });
      expect(h.written.filter((m) => m.t === 'unseen')).toEqual([]);
    }
  });

  it('a draft the wearer asked for is never sent back as unseen, wherever it lands', async () => {
    const h = await ready();
    h.c.event({ t: 'incoming', person: leo, message: LEO_MSG, gist: null });
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: SUGGESTION });
    expect(h.written.filter((m) => m.t === 'unseen')).toEqual([]);
  });
});

const LATER: Bubble = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:29:00Z', text: 'Actually wait, I can only make it at seven now, is that ok?' };
const PROMISE = { id: 'p1', text: 'Mia sends the photos.', mine: false, name: 'Mia', person: mia, due: '1970-01-01T00:00:00Z', at: '1970-01-01T00:00:00Z', from: 'message' as const };

describe('her newer message in place of the reply he suggested', () => {
  it('takes the card, and a send window running on the old reply stops: nothing is sent', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.event(ARRIVED);
    h.c.input({ t: 'tap' });
    expect(h.card()).toMatchObject({ k: 'draft', state: 'window' });
    h.clock.advance(1_000);
    h.c.event({ t: 'incoming', person: mia, message: LATER, gist: null });
    expect(h.card()).toMatchObject({ k: 'incoming', message: LATER });
    h.clock.advance(70_000);
    expect(h.sends()).toEqual([]);
  });

  it('a send written just before it came, and refused for that, is not left as on its way: today says it was not sent, and a due promise can come', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.event(ARRIVED);
    h.c.input({ t: 'tap' });
    h.clock.advance(2_000);
    expect(h.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
    h.c.event({ t: 'incoming', person: mia, message: LATER, gist: null });
    h.c.event({ t: 'dismiss', why: 'dropped' });
    expect(h.card()).toMatchObject({ k: 'incoming', message: LATER });
    expect(h.trail()[0]).toMatchObject({ kind: 'dropped', text: `Not sent to Mia: ${SUGGESTION}` });
    // nothing is on its way any more: a promise that is due comes once the lens has been dark a while
    h.c.input({ t: 'down' });
    h.c.event({ t: 'pledge', pledge: PROMISE, quiet: true });
    h.clock.advance(6_000);
    expect(h.card()).toMatchObject({ k: 'due' });
  });

  it('a send the server took stays on its way whatever else is dropped, and its sent card comes', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.event(ARRIVED);
    h.c.input({ t: 'tap' });
    h.clock.advance(2_000);
    h.c.event({ t: 'sending', id: 'd1' });
    h.c.event({ t: 'incoming', person: mia, message: LATER, gist: null });
    h.c.event({ t: 'dismiss', why: 'dropped' });
    expect(h.trail().map((e) => e.kind)).not.toContain('dropped');
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T14:30:00Z', sample: true });
    expect(h.card()).toMatchObject({ k: 'sent', text: SUGGESTION });
  });
});

const CLOSING: Bubble = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:31:00Z', text: 'Actually they close at 7, can you make it by 6:30?' };
const TWENTY = "I'm about twenty minutes away.";
const DICTATED: Extract<ServerEvent, { t: 'draft' }> = { t: 'draft', id: 'd1', person: mia, text: TWENTY, answers: ARE_YOU };
const AGAIN: ServerEvent = { ...DICTATED, newer: [CLOSING] };

/** "Tell Mia I'm about twenty minutes away.": its draft, written and waiting. */
function dictated(h: Awaited<ReturnType<typeof ready>>): void {
  h.c.event({ t: 'catch', kind: 'tell' });
  h.c.event({ t: 'heard', text: "Tell Mia I'm about twenty minutes away.", final: true });
  h.c.event({ t: 'person', person: mia });
  h.c.event({ t: 'replying', person: mia, message: ARE_YOU });
  h.c.event({ t: 'words', text: TWENTY });
  h.c.event(DICTATED);
}

describe('her newer message on the wearer\'s own draft', () => {
  it('the same draft, its card changed in place: her message above it after the one it answers, and its minute as it was', async () => {
    const h = await ready();
    dictated(h);
    h.clock.advance(20_000);
    h.c.event(AGAIN);
    expect(h.card()).toEqual({ k: 'draft', id: 'd1', person: mia, text: TWENTY, state: 'waiting', answers: ARE_YOU, newer: [CLOSING] });
    expect(screenFor(h.card(), AT).above).toMatchObject({ text: CLOSING.text, more: [ARE_YOU.text] });
    // the lens lets it go 55 s after it first came, as before
    h.clock.advance(35_100);
    expect(h.card()).toMatchObject({ k: 'gone', why: 'expired', answers: CLOSING, more: [ARE_YOU] });
    expect(h.sends()).toEqual([]);
  });

  it('a send window running on it stops: nothing is sent, and a tap with her message in view sends it', async () => {
    const h = await ready();
    dictated(h);
    h.c.input({ t: 'tap' });
    h.clock.advance(1_000);
    h.c.event(AGAIN);
    expect(h.card()).toMatchObject({ k: 'draft', state: 'waiting', newer: [CLOSING] });
    h.clock.advance(5_000);
    expect(h.sends()).toEqual([]);
    h.c.input({ t: 'tap' });
    h.clock.advance(2_000);
    expect(h.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
  });

  it('a send already on its way goes on, and its sent card keeps her message above, with no page of its own', async () => {
    const h = await ready();
    dictated(h);
    h.c.input({ t: 'tap' });
    h.clock.advance(2_000);
    const from = h.cards.length;
    h.c.event(AGAIN);
    expect(h.card()).toMatchObject({ k: 'draft', state: 'sending', newer: [CLOSING] });
    h.c.event({ t: 'sending', id: 'd1' });
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T14:31:30Z', sample: true });
    expect(h.card()).toMatchObject({ k: 'sent', answers: CLOSING, more: [ARE_YOU] });
    expect(await pagesFor(h.cards.slice(from))).toBe(1);
  });

  it('it asks nothing more: a question the lens put up ends', async () => {
    const h = await ready();
    dictated(h);
    h.c.event({ t: 'unsure', id: 'd1' });
    expect(h.card()).toMatchObject({ unsure: true });
    h.c.event(AGAIN);
    expect(h.card()).not.toHaveProperty('unsure');
  });

  it('a draft put away before it came stays away: swiped, sent or gone, it never comes back, and nothing is sent', async () => {
    const d = await ready();
    dictated(d);
    d.c.input({ t: 'down' });
    d.c.event(AGAIN);
    expect(d.card()).toMatchObject({ k: 'gone', why: 'dropped' });
    const o = await ready();
    dictated(o);
    o.c.event({ t: 'catch', kind: 'tell' });
    o.c.event(AGAIN);
    expect(o.card().k).toBe('catch');
    for (const h of [d, o]) {
      h.clock.advance(70_000);
      expect(h.sends()).toEqual([]);
    }
  });

  it('a line said over it most likely answers her newer message: the catch shows it as the one it answers', async () => {
    const h = await ready();
    dictated(h);
    h.c.event(AGAIN);
    h.c.event({ t: 'catch', kind: 'tell' });
    expect(h.card()).toMatchObject({ k: 'catch', reply: { chat: 'c-mia', message: CLOSING, more: [ARE_YOU] } });
  });
});

const SOPHIA: Person = { name: 'Sophia Lind', network: 'telegram', chat: 'c-sophia', others: 0 };
const WROTE: ServerEvent = { ...DICTATED, wrote: [leo] };
const USED = { from: 'Sophia Lind', network: 'telegram', at: '2026-11-24T06:40:00Z', text: 'My train gets in tomorrow at 16:42, platform 3' };

describe('who wrote while a draft waits, on its card', () => {
  it('one line on its corner row names them, and draws the eye once; nothing else of the card changes', async () => {
    const h = await ready();
    dictated(h);
    h.c.event(WROTE);
    expect(h.card()).toEqual({ k: 'draft', id: 'd1', person: mia, text: TWENTY, state: 'waiting', answers: ARE_YOU, wrote: [leo] });
    const step = screenFor(h.card(), AT).step;
    expect(step).toEqual({ text: '└  Leo wrote', level: 2, flash: 2000, room: 360, keep: 3 });
    expect(screenFor(h.card(), AT).under.text).toBe('Not sent yet.');
    h.c.event({ ...DICTATED, wrote: [leo, SOPHIA] });
    expect(screenFor(h.card(), AT).step.text).toBe('└  Leo and Sophia wrote');
  });

  it('after where its facts came from, on the same row', async () => {
    const h = await ready();
    tellOf(h, { ...DICTATED, uses: [USED] });
    h.c.event({ ...DICTATED, uses: [USED], wrote: [leo] });
    expect(screenFor(h.card(), AT).step.text).toBe('└  from Sophia, Telegram  ·  Leo wrote');
  });

  it('it never stops a send window: the tap\'s send goes, and the line stands only on a draft that waits', async () => {
    const h = await ready();
    dictated(h);
    h.c.input({ t: 'tap' });
    h.clock.advance(1_000);
    h.c.event(WROTE);
    expect(h.card()).toMatchObject({ k: 'draft', state: 'window', wrote: [leo] });
    expect(screenFor(h.card(), AT).step.text).toBe('');
    h.clock.advance(1_000);
    expect(h.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
    // a window stopped by a swipe waits again, and then says who wrote
    const s = await ready();
    dictated(s);
    s.c.input({ t: 'tap' });
    s.c.event(WROTE);
    s.c.input({ t: 'down' });
    s.clock.advance(1_600);
    expect(s.card()).toMatchObject({ k: 'draft', state: 'waiting' });
    expect(screenFor(s.card(), AT).step.text).toBe('└  Leo wrote');
    expect(s.sends()).toEqual([]);
  });

  it('it keeps a question the lens asks, and the line stands with it', async () => {
    const h = await ready();
    dictated(h);
    h.c.event({ t: 'unsure', id: 'd1' });
    h.c.event(WROTE);
    expect(h.card()).toMatchObject({ unsure: true, wrote: [leo] });
    expect(screenFor(h.card(), AT).step.text).toBe('└  Leo wrote');
  });

  it('by the lens\'s own measure it keeps clear of Fidget\'s corner, and a long one keeps who wrote', async () => {
    const people = ['Leo Salminen', 'Sophia Lind', 'Jonas Berg', 'Anna Virtanen', 'Mia Korhonen', 'Sofia Marin'].map((name, i): Person => ({ name, network: 'telegram', chat: `c${i}`, others: 0 }));
    const lines: string[] = [];
    for (let n = 1; n <= 3; n++) {
      for (const uses of [undefined, [USED]]) {
        const card: Card = { k: 'draft', id: 'd1', person: mia, text: TWENTY, state: 'waiting', answers: ARE_YOU, wrote: people.slice(0, n), ...(uses ? { uses } : {}) };
        lines.push(await stepOnLens(card));
      }
    }
    // with where its facts came from when both fit; who wrote alone when they do not; cut at its start when even that is long
    expect(lines.slice(0, 2)).toEqual(['└  Leo wrote', '└  from Sophia, Telegram  ·  Leo wrote']);
    expect(lines[3]).toBe('└  Leo and Sophia wrote');
    const many = ['Maximiliana', 'Bartholomew', 'Constantine', 'Evangelina'].map((name, i): Person => ({ name, network: 'telegram', chat: `x${i}`, others: 0 }));
    lines.push(await stepOnLens({ k: 'draft', id: 'd1', person: mia, text: TWENTY, state: 'waiting', uses: [USED], wrote: many }));
    expect(lines.at(-1)).toBe('└  …Constantine and Evangelina wrote');
    for (const l of lines) {
      expect(pretextMeasure.width(l)).toBeLessThanOrEqual(360);
      expect(8 + pretextMeasure.width(l) < 376).toBe(true);
      expect(l.endsWith('wrote')).toBe(true);
      expect(l).not.toMatch(/\u2014/u);
    }
  });

  it('shown again, newer or naming who wrote, it writes no send on any card, beyond the one a tap before it started', async () => {
    const reach: [string, (h: Awaited<ReturnType<typeof ready>>) => void, number][] = [
      ['dark', () => {}, 0],
      ['her new message', (h) => h.c.event(INCOMING), 0],
      ['a catch', (h) => h.c.event({ t: 'catch', kind: 'tell' }), 0],
      ['a draft being written', (h) => { tellOf(h, null); h.c.event({ t: 'words', text: 'Running' }); }, 0],
      ['the draft waiting', (h) => dictated(h), 0],
      ['its window', (h) => { dictated(h); h.c.input({ t: 'tap' }); }, 1],
      ['stopped', (h) => { dictated(h); h.c.input({ t: 'tap' }); h.c.input({ t: 'down' }); }, 0],
      ['sending', (h) => { dictated(h); h.c.input({ t: 'tap' }); h.clock.advance(2_000); }, 1],
      ['gone', (h) => { dictated(h); h.c.input({ t: 'down' }); }, 0],
    ];
    for (const [name, to, tapped] of reach) {
      for (const again of [AGAIN, WROTE]) {
        const h = await ready();
        to(h);
        h.c.event(again);
        h.clock.advance(70_000);
        // a newer message stops a window before its two seconds are up; naming who wrote never does
        const sends = name === 'its window' && again === AGAIN ? 0 : tapped;
        expect([name, again === AGAIN ? 'newer' : 'wrote', h.sends().length]).toEqual([name, again === AGAIN ? 'newer' : 'wrote', sends]);
      }
    }
  });
});

/** A dictated draft: its catch, and this draft event (none: still being written). */
function tellOf(h: Awaited<ReturnType<typeof ready>>, draft: ServerEvent | null): void {
  h.c.event({ t: 'catch', kind: 'tell' });
  h.c.event({ t: 'heard', text: "Tell Mia I'm about twenty minutes away.", final: true });
  h.c.event({ t: 'person', person: mia });
  if (draft !== null) h.c.event(draft);
}

/** The corner row of a card as the lens's renderer writes it, by the lens's own measure. */
async function stepOnLens(card: Card): Promise<string> {
  let step = '';
  const writer: Writer = {
    page: async (page) => { step = page.texts.find((t) => t.name === 'step')?.text ?? ''; },
    text: async (_id, name, text) => { if (name === 'step') step = text; },
    picture: async () => {},
  };
  const renderer = createRenderer(writer, art, pretextMeasure);
  await renderer.show(screenFor(card, AT));
  return step.split('\n').at(-1) ?? '';
}

const WINE = "I'm about twenty minutes away, I'll bring the wine.";
const incomingLines = (h: Awaited<ReturnType<typeof ready>>) => h.trail().filter((e) => e.kind === 'incoming').map((e) => e.text);

describe('her newer message on the wearer\'s draft in today\'s trail', () => {
  it('kept once, as a new message is, when it comes on the draft; the send comes after it', async () => {
    const h = await ready();
    dictated(h);
    h.c.event(AGAIN);
    h.c.event({ ...AGAIN, wrote: [leo] });   // the same draft again, naming who wrote: her message is no news
    h.c.input({ t: 'tap' });
    h.clock.advance(2_000);
    h.c.event({ t: 'sending', id: 'd1' });
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T14:31:30Z', sample: true });
    expect(h.trail().map((e) => `${e.kind}: ${e.text}`)).toEqual([`sent: Sent to Mia: ${TWENTY}`, `incoming: Mia: ${CLOSING.text}`]);
  });

  it('kept also when the lens has let the draft go first (its minute ends there before the server\'s), once, and nothing comes back', async () => {
    const h = await ready();
    dictated(h);
    h.clock.advance(55_100);
    expect(h.card()).toMatchObject({ k: 'gone', why: 'expired' });
    h.c.event(AGAIN);
    h.c.event({ ...AGAIN, wrote: [leo] });
    expect(h.card()).toMatchObject({ k: 'gone', why: 'expired' });
    expect(incomingLines(h)).toEqual([`Mia: ${CLOSING.text}`]);
  });

  it('a second message of hers is kept on its own, the newest first', async () => {
    const LATE: Bubble = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:31:40Z', text: 'Or 6:45 at the latest.' };
    const h = await ready();
    dictated(h);
    h.c.event(AGAIN);
    h.c.event({ ...DICTATED, newer: [CLOSING, LATE] });
    expect(incomingLines(h)).toEqual([`Mia: ${LATE.text}`, `Mia: ${CLOSING.text}`]);
  });
});

describe('her newer message stays above the wearer\'s draft when a line of his writes it again', () => {
  /** "Also say I'll bring the wine." over the draft with her message: its catch, and the changed draft as the server sends it. */
  function changed(h: Awaited<ReturnType<typeof ready>>, answers: Bubble | undefined): void {
    h.c.event({ t: 'catch', kind: 'tell' });
    h.c.event({ t: 'heard', text: "Also say I'll bring the wine.", final: true });
    h.c.event({ t: 'person', person: mia });
    if (answers) h.c.event({ t: 'replying', person: mia, message: answers });
    h.c.event({ t: 'words', text: WINE });
    const d2: Extract<ServerEvent, { t: 'draft' }> = { t: 'draft', id: 'd2', person: mia, text: WINE, ...(answers ? { answers } : {}) };
    h.c.event(d2);
    h.c.event({ ...d2, newer: [CLOSING] });
  }

  it('the changed draft, shown again with her message, has it above after the one it answers, and today keeps it once', async () => {
    const h = await ready();
    dictated(h);
    h.c.event(AGAIN);
    changed(h, ARE_YOU);
    expect(h.card()).toMatchObject({ k: 'draft', id: 'd2', text: WINE, state: 'waiting', answers: ARE_YOU, newer: [CLOSING] });
    expect(screenFor(h.card(), AT).above).toMatchObject({ text: CLOSING.text, more: [ARE_YOU.text] });
    expect(incomingLines(h)).toEqual([`Mia: ${CLOSING.text}`]);
  });

  it('from the catch to the changed draft shown again her message stays above, after the one it answers, and the lens writes no page of its own', async () => {
    for (const answers of [ARE_YOU, undefined]) {
      const h = await ready();
      dictated(h);
      h.c.event(AGAIN);
      const from = h.cards.length - 1;
      changed(h, answers);
      const shown = h.cards.slice(from);
      // every card of the change shows "Are you on your way?" and then her message, the newest last
      const lines = shown.map((c) => (c.k === 'draft' ? [...(c.more ?? []), ...(c.answers ? [c.answers] : []), ...(c.newer ?? [])] : c.k === 'catch' && c.reply ? [...(c.reply.more ?? []), c.reply.message] : []).map((b) => b.text));
      expect(lines.filter((l) => l.length > 0)).toEqual(lines.filter((l) => l.length > 0).map(() => [ARE_YOU.text, CLOSING.text]));
      expect([answers?.text, await pagesFor(shown)]).toEqual([answers?.text, 1]);
    }
  });

  it('when the server names nothing it answers, the card keeps what the catch showed, and her message is above it once', async () => {
    const h = await ready();
    dictated(h);
    h.c.event(AGAIN);
    changed(h, undefined);
    expect(h.card()).toMatchObject({ k: 'draft', id: 'd2', answers: ARE_YOU, newer: [CLOSING] });
    expect(h.card()).not.toHaveProperty('more');
    expect(screenFor(h.card(), AT).above).toMatchObject({ text: CLOSING.text, more: [ARE_YOU.text] });
  });
});
