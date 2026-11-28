// @vitest-environment happy-dom
// The tour on a page with no glasses (a browser): the page's own microphone is off until he turns it on, and until he
// teaches his voice the page takes every voice as his. G4b's yellow button turns the microphone on, with Skip under it;
// left alone with it off, Fidget goes on without calling him shy; P5 says where the lens is; and P4 and G6 promise only
// what holds whoever speaks while no voice is taught. On the glasses, which tell his voice from another, none of it applies.
import { describe, expect, it, vi } from 'vitest';
import { READ_TEXT, READ_WORDS } from '@fidget/shared';
import { HELP_ACT_MS, HELP_MS, createTour, sayBoxes } from '../src/tour';
import { CORNER, P4_QUIET, PAGE, PHONE } from '../src/tour-copy';
import { copyFor, mountTourPhone, type TourPhoneActions, type TourView } from '../src/tour-phone';
import type { Card } from '../src/types';
import { createVoice } from '../src/voice';
import { fakeClock } from './fake-clock';

const MIA = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 } as const;
const DRAFT: Card = { k: 'draft', id: 'd1', person: MIA, text: "I'm ten minutes late.", state: 'waiting' };

/** 100 ms of a steady tone loud enough to count as voiced. */
function voiced(): Uint8Array {
  const out = new Uint8Array(3200);
  const view = new DataView(out.buffer);
  for (let i = 0; i < 1600; i += 1) view.setInt16(i * 2, Math.round(8000 * Math.sin(i / 3)), true);
  return out;
}

/** The tour and the reading as the app puts them together. page: the host is a page, its microphone off, no voice taught. */
function world(o: { page?: boolean } = {}) {
  const clock = fakeClock(0);
  const views: (TourView | null)[] = [];
  const boxes: (readonly [string, string] | null)[] = [];
  const cards: string[] = [];
  const w = {
    clock, views, cards,
    card: { k: 'dark' } as Card,
    micOn: false,
    turnedOn: 0,
    tour: null as unknown as ReturnType<typeof createTour>,
    show(c: Card) {
      w.card = c;
      w.tour.seen(c);
    },
    box: () => boxes.at(-1) ?? null,
    copy: () => copyFor(views.at(-1)!),
  };
  const voice = createVoice({
    store: { get: async () => '', set: async () => undefined },
    clock, keeps: false, show: () => undefined, told: () => true, send: () => true, out: () => undefined,
    lens: (c) => {
      if (c !== null) w.show(c);
      else if (w.card.k === 'reading') w.show({ k: 'dark' });
    },
    mic: () => undefined,
  });
  w.tour = createTour({
    clock,
    store: { get: async () => '', set: async () => undefined },
    keeps: true,
    look: (l) => boxes.push(l?.box?.lines ?? null),
    splash: () => Promise.resolve(),
    put: (c) => void (w.card = c),
    card: () => w.card,
    settled: () => true,
    input: () => undefined,
    say: () => true,
    pass: () => undefined,
    drop: () => undefined,
    keep: () => undefined,
    online: () => true,
    touring: () => undefined,
    reschedule: () => undefined,
    listen: () => 'always',
    voices: () => 'all',
    setListen: () => undefined,
    setVoices: () => undefined,
    phone: (v) => views.push(v),
    lensCard: (what) => void cards.push(what),
    read: () => voice.clip() === null && voice.teach({ tries: 2, tour: true }),
    unread: () => voice.stop(),
    ...(o.page === true ? { page: { micOn: () => w.micOn, turnOn: () => void (w.turnedOn += 1), taught: () => voice.clip() !== null } } : {}),
  });
  return Object.assign(w, { voice });
}

/** From a first open, on the phone's buttons, to the phone screen `screen`. */
async function toPhone(screen: 'P4' | 'P5', o: Parameters<typeof world>[0] = {}) {
  const r = world(o);
  await r.tour.start('stored');
  for (let i = 0; i < (screen === 'P4' ? 6 : 7); i++) r.tour.act();
  expect(r.tour.phoneStep()).toBe(screen);
  return r;
}

/** On through G3's tap and G4, to G4b. */
async function toG4b(o: Parameters<typeof world>[0] = {}) {
  const r = await toPhone('P5', o);
  r.tour.act();
  r.clock.advance(300 + 6000);
  r.tour.act();               // G3: tap for me
  r.clock.advance(3000);      // G4's moment
  expect(r.tour.step()).toBe('G4b');
  return r;
}

/** The microphone is on, and he reads the whole text. */
function readAll(r: ReturnType<typeof world>) {
  r.micOn = true;
  r.tour.mic();
  for (const words of [3, 9, 13, 18, READ_WORDS.length]) {
    for (let i = 0; i < 10; i++) r.voice.frame(voiced());
    r.clock.advance(1000);
    r.voice.event({ t: 'read', words });
  }
}

describe('the step for his voice on a page', () => {
  it('with the microphone off the yellow button turns it on, Skip is the text button under it, and no line names a button', async () => {
    const r = await toG4b({ page: true });
    expect(r.copy()).toEqual({ line: 'Read this out loud, so I know your voice.', field: READ_TEXT, action: 'Turn on the microphone', second: 'Skip', read: 0 });
    r.tour.act();
    expect([r.turnedOn, r.tour.step()]).toEqual([1, 'G4b']);
    r.tour.second();
    expect(r.tour.step()).toBe('G5');
    expect(r.voice.clip()).toBeNull();
  });

  it('once the microphone is on the yellow button is Skip again, with nothing under it', async () => {
    const r = await toG4b({ page: true });
    r.micOn = true;
    r.tour.mic();
    expect(r.copy()).toEqual({ line: 'Read this out loud, so I know your voice.', field: READ_TEXT, action: 'Skip', read: 0 });
    r.tour.second();
    expect(r.tour.step()).toBe('G4b');
    r.tour.act();
    expect([r.turnedOn, r.tour.step()]).toEqual([0, 'G5']);
  });

  it('left alone with the microphone off, he says only that he goes on: nobody is called shy for sound that never reached him', async () => {
    const r = await toG4b({ page: true });
    r.clock.advance(HELP_MS);
    expect(r.box()).toEqual(CORNER.readNever);
    r.clock.advance(HELP_ACT_MS);
    expect(r.tour.step()).toBe('G5');
  });

  it('the wait begins again when the microphone goes on, so the time the browser took to ask is not counted against him', async () => {
    const r = await toG4b({ page: true });
    r.clock.advance(HELP_MS - 1000);
    r.micOn = true;
    r.tour.mic();
    r.clock.advance(2000);
    expect([r.tour.step(), r.box()]).toEqual(['G4b', CORNER.read]);
    r.clock.advance(HELP_MS - 2000);
    expect(r.box()).toEqual(CORNER.shyRead);   // the microphone was on and he read nothing
    r.clock.advance(HELP_ACT_MS);
    expect(r.tour.step()).toBe('G5');
  });

  it('once he has read it the button is Skip again, even with the microphone turned off in that moment', async () => {
    const r = await toG4b({ page: true });
    readAll(r);
    expect(r.card).toMatchObject({ k: 'reading', state: 'done' });
    r.micOn = false;
    r.tour.mic();
    expect([r.copy().action, r.copy().second, r.box()]).toEqual(['Skip', undefined, CORNER.readGot]);
  });

  it('on the glasses the step has its own words: the line, where the text is, and Skip, and his help asks if he is shy', async () => {
    const r = await toG4b();
    expect(r.copy()).toEqual({ ...PHONE.G4b, read: 0 });
    r.clock.advance(HELP_MS);
    expect(r.box()).toEqual(CORNER.shyRead);
  });

  it('the phone screen shows both buttons, and each does its own', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '';
    const actions: TourPhoneActions = { act: vi.fn(), second: vi.fn(), end: vi.fn(), setListen: vi.fn(), setVoices: vi.fn() };
    const phone = mountTourPhone(document.body, document.createElement('div'), actions);
    const q = (sel: string) => document.querySelector<HTMLElement>(sel)!;
    phone.show({ screen: 'G4b', listen: 'always', voices: 'all', says: null, read: 0, page: { micOff: true, taught: false } });
    expect([q('[data-act]').textContent, q('[data-second]').hidden, q('[data-second]').textContent, q('[data-quiet]').hidden]).toEqual(['Turn on the microphone', false, 'Skip', true]);
    q('[data-second]').click();
    expect([vi.mocked(actions.second).mock.calls.length, vi.mocked(actions.act).mock.calls.length]).toEqual([1, 0]);
    phone.show({ screen: 'G4b', listen: 'always', voices: 'all', says: null, read: 0, page: { micOff: false, taught: false } });
    expect([q('[data-act]').textContent, q('[data-second]').hidden]).toEqual(['Skip', true]);
    vi.useRealTimers();
  });
});

describe('the phone\'s card once the tour is over', () => {
  it('shows Fidget as the splash does until Done, then the lens again when the tour is shown again', async () => {
    const r = await toG4b();
    r.tour.act();                // Skip the reading: G5
    r.show({ k: 'error', kind: 'offline' });   // the network went: his line, then the bye
    r.clock.advance(3000 + 10_000);
    expect([r.tour.step(), r.views.at(-1)]).toEqual(['off', expect.objectContaining({ screen: 'G14', done: true })]);
    expect(r.cards.at(-1)).toBe('splash');
    r.tour.act();                // Done
    expect(r.views.at(-1)).toBeNull();
    r.tour.again();
    expect(r.cards.at(-1)).toBe('live');
  });
});

describe('what the tour promises on a page', () => {
  const at = (r: ReturnType<typeof world>) => {
    r.show(DRAFT);   // G5's line came back as a draft: G6
    expect(r.tour.step()).toBe('G6');
  };

  it('with no voice taught, G6 says what holds whoever speaks, on the lens and on the phone', async () => {
    const r = await toG4b({ page: true });
    r.tour.second();   // the reading skipped
    at(r);
    expect(r.box()).toEqual(['Nothing goes until you', 'tap or say so.']);
    expect(r.copy()).toEqual({ line: 'Tap your temple to send.', quiet: 'Nothing goes until you tap or say so.', action: 'Tap for me' });
  });

  it('with his voice taught in the step before, G6 keeps its words', async () => {
    const r = await toG4b({ page: true });
    readAll(r);
    r.clock.advance(3000);
    expect([r.tour.step(), r.voice.clip() !== null]).toEqual(['G5', true]);
    at(r);
    expect(r.box()).toEqual(CORNER.promise);
    expect(r.copy()).toEqual(PHONE.G6);
  });

  it('on the glasses, which tell his voice from another, G6 keeps its words with no voice taught', async () => {
    const r = await toG4b();
    r.tour.act();   // Skip
    at(r);
    expect(r.box()).toEqual(CORNER.promise);
    expect(r.copy()).toEqual(PHONE.G6);
  });

  it('P4 says the same while every voice counts as his, and its other choices keep their lines', async () => {
    const r = await toPhone('P4', { page: true });
    expect(r.copy().quiet).toBe('I answer what I know, whoever asks. Nothing goes until you tap or say so.');
    const page = { micOff: false, taught: false } as const;
    expect(copyFor({ screen: 'P4', listen: 'always', voices: 'mine', says: null, page }).quiet).toBe(P4_QUIET.mine);
    expect(copyFor({ screen: 'P4', listen: 'hold', voices: 'all', says: null, page }).quiet).toBe(P4_QUIET.hold);
    expect(copyFor({ screen: 'P4', listen: 'always', voices: 'all', says: null, page: { micOff: false, taught: true } }).quiet).toBe(P4_QUIET.all);
    expect((await toPhone('P4')).copy().quiet).toBe(P4_QUIET.all);
  });

  it('P5 says where the lens is when there are no glasses to put on', async () => {
    expect((await toPhone('P5', { page: true })).copy()).toEqual({ ...PHONE.P5, quiet: 'No glasses? Watch the lens right here.' });
    expect((await toPhone('P5')).copy()).toEqual(PHONE.P5);
  });

  it('the page\'s words are plain, and the new line on the lens is no longer than the longest he says there', () => {
    const all = [...Object.values(PAGE), CORNER.nothing.join(' ')];
    for (const text of all) {
      expect(text, text).not.toMatch(/\u2014|\bAI\b|the first/);
      expect(text[0], text).toBe(text[0].toUpperCase());
    }
    // The corner's box is as wide as its widest line: by a measure of a letter each, the new line does not widen it.
    const letters = { width: (s: string) => s.length } as Parameters<typeof sayBoxes>[0];
    const others = Object.entries(CORNER).filter(([name]) => name !== 'nothing').flatMap(([, v]) => (Array.isArray(v) ? [v] : Object.values(v))).flat() as string[];
    const widest = Math.max(...others.map((l) => l.length));
    expect(Math.max(...CORNER.nothing.map((l) => l.length))).toBeLessThanOrEqual(widest);
    expect(sayBoxes(letters).corner.w).toBe(widest + 2 * (1 + 4 + 2));
  });
});
