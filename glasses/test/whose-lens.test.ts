// "Was that you?" on the lens: over the draft it is about, or on a card of its own. Only a tap says yes; a swipe, its time, or a card
// that takes it off the lens says no; and a draft it is asked about is never sent while it is up.
import { describe, expect, it } from 'vitest';
import type { ClientMessage, Person, ServerEvent } from '@fidget/shared';
import { createController, WHOSE_LENS_MS, WINDOW_MS } from '../src/controller';
import { pretextMeasure } from '../src/renderer';
import { screenFor } from '../src/screens';
import type { Card } from '../src/types';
import { fakeClock } from './fake-clock';

const mia: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 'c-mia', others: 0 };
const DRAFT = "I'm ten minutes late.";
const SHOWN: Extract<ServerEvent, { t: 'draft' }> = { t: 'draft', id: 'd1', person: mia, text: DRAFT };
const AT = { now: new Date('2026-11-24T16:00:00Z'), zone: 'Europe/Helsinki', listen: 'always', record: false } as const;

async function lens(o: { held?: boolean; free?: boolean } = {}) {
  const clock = fakeClock(0);
  const written: ClientMessage[] = [];
  const c = createController({
    set: (card) => { if (card.k === 'draft' && card.state === 'window') c.shown(); },
    settled: () => true, redraw: () => {}, restyle: () => {}, hold: () => {},
    session: { send: (m) => { written.push(m); return true; }, reconnect: () => {} },
    hear: () => {},
    store: { get: async () => '', set: async () => {} },
    clock, today: () => '2026-11-24', zone: 'Europe/Helsinki', exit: () => {}, phone: () => {}, scripted: false,
    ...(o.free === false ? { free: () => false } : {}),
  });
  await c.start();
  c.link(true);
  c.event({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' });
  clock.advance(1500);
  return { c, clock, written, mines: () => written.filter((m) => m.t === 'mine'), sends: () => written.filter((m) => m.t === 'send') };
}

function draftUp(l: Awaited<ReturnType<typeof lens>>): void {
  l.c.event({ t: 'catch', kind: 'tell' });
  l.c.event({ t: 'heard', text: "Tell Mia I'm ten minutes late.", final: true });
  l.c.event({ t: 'person', person: mia });
  l.c.event(SHOWN);
}

const ask = (does: Extract<ServerEvent, { t: 'whose' }>['does'], draft?: string): Extract<ServerEvent, { t: 'whose' }> =>
  ({ t: 'whose', id: 'q1', heard: "Tell Mia I'm ten minutes late.", does, ...(draft !== undefined ? { draft } : {}) });

describe('over a message written from a line that may not be his', () => {
  it('the draft gets the question; a tap there never starts the window, it says yes, and then a tap sends', async () => {
    const l = await lens();
    draftUp(l);
    l.c.event(ask('write', 'd1'));
    expect(l.c.card()).toMatchObject({ k: 'draft', id: 'd1', state: 'waiting', whose: { id: 'q1', does: 'write' } });
    const screen = screenFor(l.c.card(), AT);
    expect(screen.under.text).toBe('Was that you?');
    expect(screen.hint).toBe('tap: yes  ·  swipe: no');
    l.c.input({ t: 'tap' });
    expect(l.mines()).toEqual([{ t: 'mine', id: 'q1', yes: true }]);
    expect(l.c.card()).toMatchObject({ k: 'draft', state: 'waiting' });
    expect(l.c.card()).not.toHaveProperty('whose');
    l.clock.advance(WINDOW_MS + 100);
    expect(l.sends()).toEqual([]);
    l.c.input({ t: 'tap' });
    l.clock.advance(WINDOW_MS);
    expect(l.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
  });

  it('a swipe says no: nothing was done, and the draft goes', async () => {
    const l = await lens();
    draftUp(l);
    l.c.event(ask('write', 'd1'));
    l.c.input({ t: 'down' });
    expect(l.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }]);
    expect(l.c.card()).toMatchObject({ k: 'gone', why: 'dropped', text: DRAFT });
    expect(l.written.filter((m) => m.t === 'drop')).toEqual([]);
  });

  it(`with no answer for ${WHOSE_LENS_MS / 1000} s it says no for itself, and nothing is sent`, async () => {
    const l = await lens();
    draftUp(l);
    l.c.event(ask('write', 'd1'));
    l.clock.advance(WHOSE_LENS_MS - 1);
    expect(l.mines()).toEqual([]);
    l.clock.advance(1);
    expect(l.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }]);
    expect(l.c.card()).toMatchObject({ k: 'gone' });
    l.clock.advance(60_000);
    expect(l.sends()).toEqual([]);
  });

  it('the server\'s word to send it while the question is up starts nothing', async () => {
    const l = await lens();
    draftUp(l);
    l.c.event(ask('write', 'd1'));
    l.c.event({ t: 'sendit', id: 'd1' });
    l.clock.advance(WINDOW_MS + 100);
    expect(l.sends()).toEqual([]);
    expect(l.c.card()).toMatchObject({ k: 'draft', state: 'waiting', whose: { id: 'q1' } });
  });

  it('a send window running when the question comes stops: the question stands in its place', async () => {
    const l = await lens();
    draftUp(l);
    l.c.input({ t: 'tap' });
    expect(l.c.card()).toMatchObject({ state: 'window' });
    l.c.event(ask('write', 'd1'));
    l.clock.advance(WINDOW_MS + 100);
    expect(l.sends()).toEqual([]);
    expect(l.c.card()).toMatchObject({ state: 'waiting', whose: { id: 'q1' } });
  });

  it('a card that takes the question off the lens says no', async () => {
    const l = await lens();
    draftUp(l);
    l.c.event(ask('write', 'd1'));
    l.c.event({ t: 'catch', kind: 'ask' });
    expect(l.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }]);
  });

  it('a newer message of theirs on the same draft keeps the question up', async () => {
    const l = await lens();
    draftUp(l);
    l.c.event(ask('write', 'd1'));
    l.c.event({ ...SHOWN, newer: [{ from: 'Mia Korhonen', mine: false, at: '2026-11-24T16:00:10Z', text: 'Where are you?' }] });
    expect(l.c.card()).toMatchObject({ k: 'draft', whose: { id: 'q1' } });
    expect(l.mines()).toEqual([]);
  });
});

describe('over a draft that waits, for a send, a drop or a change by voice', () => {
  it('"Send it.": tap: yes, send it; the window comes from the server\'s word after it', async () => {
    const l = await lens();
    draftUp(l);
    l.c.event({ ...ask('send', 'd1'), heard: 'Send it.' });
    expect(screenFor(l.c.card(), AT).hint).toBe('tap: yes, send it  ·  swipe: no');
    l.c.input({ t: 'tap' });
    expect(l.mines()).toEqual([{ t: 'mine', id: 'q1', yes: true }]);
    expect(l.sends()).toEqual([]);
    l.c.event({ t: 'sendit', id: 'd1' });
    l.clock.advance(WINDOW_MS);
    expect(l.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
  });

  it('a swipe says no and the draft stays: the swipe answers the question, not the draft', async () => {
    for (const does of ['send', 'drop', 'change'] as const) {
      const l = await lens();
      draftUp(l);
      l.c.event(ask(does, 'd1'));
      l.c.input({ t: 'up' });
      expect(l.mines(), does).toEqual([{ t: 'mine', id: 'q1', yes: false }]);
      expect(l.c.card(), does).toMatchObject({ k: 'draft', id: 'd1', state: 'waiting' });
      expect(l.c.card(), does).not.toHaveProperty('whose');
      expect(l.written.filter((m) => m.t === 'drop'), does).toEqual([]);
    }
  });

  it('every hint fits the hint\'s box, and so does the line under the words', () => {
    for (const does of ['write', 'send', 'drop', 'change'] as const) {
      const card: Card = { k: 'draft', id: 'd1', person: mia, text: DRAFT, state: 'waiting', whose: { id: 'q1', does } };
      const s = screenFor(card, AT);
      expect(pretextMeasure.width(s.hint), does).toBeLessThanOrEqual(356);
      expect(pretextMeasure.width(s.under.text), does).toBeLessThanOrEqual(356);
    }
  });
});

describe('on a card of its own', () => {
  it('the line heard, what only he may do, and a tap or a swipe; then the card it covered comes back', async () => {
    for (const [does, under] of [['write', 'I only write for you.'], ['stop', 'I only stop listening for you.'], ['drop', 'I only drop it for you.']] as const) {
      const l = await lens();
      l.c.event({ t: 'answer', text: 'By the station clock.', person: null, source: null });
      const before = l.c.card();
      l.c.event({ t: 'whose', id: 'q1', heard: 'Go off the record.', does });
      const s = screenFor(l.c.card(), AT);
      expect(s.title.text, does).toBe('Was that you?');
      expect(s.words.text, does).toBe('Go off the record.');
      expect(s.under.text, does).toBe(`└  ${under}`);
      expect(s.hint, does).toBe('tap: yes  ·  swipe: no');
      expect(s.fidget?.pose, does).toBe('hears');
      l.c.input({ t: 'tap' });
      expect(l.mines(), does).toEqual([{ t: 'mine', id: 'q1', yes: true }]);
      expect(l.c.card(), does).toEqual(before);
    }
  });

  it(`a swipe or ${WHOSE_LENS_MS / 1000} s says no, and a dark lens goes dark again`, async () => {
    const l = await lens();
    l.c.event({ t: 'whose', id: 'q1', heard: "Tell Mia I'm ten minutes late.", does: 'write' });
    l.c.input({ t: 'down' });
    expect(l.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }]);
    expect(l.c.card()).toEqual({ k: 'dark' });
    l.c.event({ t: 'whose', id: 'q2', heard: "Tell Mia I'm ten minutes late.", does: 'write' });
    l.clock.advance(WHOSE_LENS_MS);
    expect(l.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }, { t: 'mine', id: 'q2', yes: false }]);
    expect(l.c.card()).toEqual({ k: 'dark' });
  });

  it('a question about a draft that is not up asks on a card of its own', async () => {
    const l = await lens();
    l.c.event({ t: 'whose', id: 'q1', heard: "Tell Mia I'm ten minutes late.", does: 'write', draft: 'd9' });
    expect(l.c.card()).toMatchObject({ k: 'whose', id: 'q1' });
  });

  it('where it cannot show it is answered no at once: under a held finger, while a send is out, while the lens is not the app\'s', async () => {
    const held = await lens();
    held.c.input({ t: 'hold', on: true });
    held.c.event({ t: 'whose', id: 'q1', heard: 'Send it.', does: 'send' });
    expect(held.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }]);
    const busy = await lens({ free: false });
    busy.c.event({ t: 'whose', id: 'q1', heard: 'Send it.', does: 'send' });
    expect(busy.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }]);
    const sending = await lens();
    draftUp(sending);
    sending.c.input({ t: 'tap' });
    sending.clock.advance(WINDOW_MS);
    sending.c.event({ t: 'whose', id: 'q1', heard: 'Send it.', does: 'send', draft: 'd1' });
    expect(sending.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }]);
  });
});
