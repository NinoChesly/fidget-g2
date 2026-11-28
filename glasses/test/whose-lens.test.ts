// "Was that you?" on the lens: over the draft it is about when it is up, or held unseen until a tap on the dark lens brings it up.
// Only a tap says yes; a swipe, its time, or a card that takes it off the lens says no; and a draft it is asked about is never sent
// while it is up.
import { describe, expect, it } from 'vitest';
import type { ClientMessage, Person, ServerEvent } from '@fidget/shared';
import { createController, WHOSE_HOLD_MS, WHOSE_LENS_MS, WINDOW_MS } from '../src/controller';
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

describe('a question with no draft to stand under: held unseen, brought up by a tap on the dark lens', () => {
  const OWN: Extract<ServerEvent, { t: 'whose' }> = { t: 'whose', id: 'q1', heard: "Tell Mia I'm ten minutes late.", does: 'write' };

  it('lights nothing by itself; a tap on the dark lens brings the card up, tells the server, and a tap there says yes', async () => {
    const l = await lens();
    l.c.event(OWN);
    expect(l.c.card()).toEqual({ k: 'dark' });
    expect(l.written.filter((m) => m.t === 'asked' || m.t === 'mine')).toEqual([]);
    l.clock.advance(WHOSE_HOLD_MS - 1);
    l.c.input({ t: 'tap' });
    expect(l.c.card()).toMatchObject({ k: 'whose', id: 'q1', does: 'write' });
    expect(l.written.filter((m) => m.t === 'asked')).toEqual([{ t: 'asked', id: 'q1' }]);
    expect(l.written.filter((m) => m.t === 'now')).toEqual([]);
    l.c.input({ t: 'tap' });
    expect(l.mines()).toEqual([{ t: 'mine', id: 'q1', yes: true }]);
    expect(l.c.card()).toEqual({ k: 'dark' });
  });

  it('the card as built: the line heard, what only he may do, the hint, Fidget listening', async () => {
    // a corner line, as "I'll keep it for you" is: no full stop
    for (const [does, under] of [['write', 'I only write for you'], ['stop', 'I only stop listening for you'], ['drop', 'I only drop it for you']] as const) {
      const l = await lens();
      l.c.event({ ...OWN, heard: 'Go off the record.', does });
      l.c.input({ t: 'tap' });
      const s = screenFor(l.c.card(), AT);
      expect(s.title.text, does).toBe('Was that you?');
      expect(s.words.text, does).toBe('Go off the record.');
      expect(s.under.text, does).toBe(`\u2514  ${under}`);
      expect(s.hint, does).toBe('tap: yes  \u00b7  swipe: no');
      expect(s.fidget?.pose, does).toBe('hears');
    }
  });

  it(`with no tap in ${WHOSE_HOLD_MS / 1000} s it is a no nobody saw, and a tap after it asks who is waiting, as on any dark lens`, async () => {
    const l = await lens();
    l.c.event(OWN);
    l.clock.advance(WHOSE_HOLD_MS);
    expect(l.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }]);
    l.c.input({ t: 'tap' });
    expect(l.c.card()).toMatchObject({ k: 'home' });
    expect(l.written.filter((m) => m.t === 'now')).toHaveLength(1);
    expect(l.written.filter((m) => m.t === 'asked')).toEqual([]);
  });

  it('once up, a swipe or its time says no', async () => {
    const swipe = await lens();
    swipe.c.event(OWN);
    swipe.c.input({ t: 'tap' });
    swipe.c.input({ t: 'down' });
    expect(swipe.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }]);
    expect(swipe.c.card()).toEqual({ k: 'dark' });
    const time = await lens();
    time.c.event(OWN);
    time.c.input({ t: 'tap' });
    time.clock.advance(WHOSE_LENS_MS);
    expect(time.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }]);
    expect(time.c.card()).toEqual({ k: 'dark' });
  });

  it('a whisper or a new message that takes the lens meanwhile takes its place: a no, and the next tap is any tap', async () => {
    const w = await lens();
    w.c.event(OWN);
    w.c.event({ t: 'whisper', asked: 'How far away is the moon?' });
    expect(w.c.card()).toMatchObject({ k: 'whisper' });
    expect(w.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }]);
    const m = await lens();
    m.c.event(OWN);
    m.c.event({ t: 'incoming', person: mia, message: { from: 'Mia Korhonen', mine: false, at: '2026-11-24T16:00:10Z', text: 'Where are you?' }, gist: null });
    expect(m.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }]);
    m.c.input({ t: 'tap' });
    expect(m.written.filter((x) => x.t === 'asked')).toEqual([]);
  });

  it('a tap on the dark lens with nothing held asks who is waiting, as it always has', async () => {
    const l = await lens();
    l.c.input({ t: 'tap' });
    expect(l.c.card()).toMatchObject({ k: 'home' });
    expect(l.written.filter((m) => m.t === 'now')).toHaveLength(1);
  });

  it('a newer question takes the place of the one held', async () => {
    const l = await lens();
    l.c.event(OWN);
    l.c.event({ ...OWN, id: 'q2', heard: 'Go off the record.', does: 'stop' });
    expect(l.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }]);
    l.c.input({ t: 'tap' });
    expect(l.c.card()).toMatchObject({ k: 'whose', id: 'q2', does: 'stop' });
  });

  it('a question about a draft that is not up is held as well', async () => {
    const l = await lens();
    l.c.event({ ...OWN, draft: 'd9' });
    expect(l.c.card()).toEqual({ k: 'dark' });
    l.c.input({ t: 'tap' });
    expect(l.c.card()).toMatchObject({ k: 'whose', id: 'q1' });
  });

  it('under a held finger it is not brought up: the tap is the hold\'s, and the question waits its time', async () => {
    const l = await lens();
    l.c.event(OWN);
    l.c.input({ t: 'hold', on: true });
    expect(l.mines()).toEqual([{ t: 'mine', id: 'q1', yes: false }]);   // the hold's catch lit the lens
  });
});

describe('over a draft that is up, the server is told at once', () => {
  it('the draft asks, and the lens says it shows the question', async () => {
    const l = await lens();
    draftUp(l);
    l.c.event(ask('write', 'd1'));
    expect(l.written.filter((m) => m.t === 'asked')).toEqual([{ t: 'asked', id: 'q1' }]);
  });

  it('while a send is out the question is held, not put on the draft', async () => {
    const l = await lens();
    draftUp(l);
    l.c.input({ t: 'tap' });
    l.clock.advance(WINDOW_MS);
    l.c.event({ t: 'whose', id: 'q1', heard: 'Send it.', does: 'send', draft: 'd1' });
    expect(l.c.card()).toMatchObject({ k: 'draft', state: 'sending' });
    expect(l.c.card()).not.toHaveProperty('whose');
  });
});
