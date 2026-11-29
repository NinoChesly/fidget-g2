import { describe, expect, it } from 'vitest';
import type { ClientMessage, Person, ServerEvent, Source } from '@fidget/shared';
import { createController, WINDOW_MS } from '../src/controller';
import { CORNER, FOR_ME, FRIEND, PROMPT, STAGE } from '../src/tour-copy';
import type { TourView } from '../src/tour-phone';
import { AWAKE_MS, ASK_WAIT_MS, AWAY_MS, createTour, FADE_IN_MS, KEY_CHECK_MS, KEY_HOW_MS, KEY_IN_MS, KEY_WAIT_MS, FRIEND_LEAD_MS, FRIEND_WAIT_MS, HELP_ACT_MS, HELP_MS, HELP_RETRY_MS, KEEP_MS, QUIET_MS, REPLY_WAIT_MS, sayBoxes, SENT_ON_MS, SOURCE_MS, type LensCard, type TourLook } from '../src/tour';
import { pretextMeasure } from '../src/renderer';
import type { Card, Input } from '../src/types';
import { SPOT, TOUR_FRAMES } from '../src/yard';
import { fakeClock } from './fake-clock';

// The sample inbox's people, as the server sends them.
const mia: Person = { name: 'Mia', network: 'telegram', chat: 's_mia', others: 0 };
const sophia: Person = { name: 'Sophia', network: 'telegram', chat: 's_sophia', others: 0 };
const VENUE: Source = {
  from: 'Sophia', network: 'telegram', at: '2026-11-24T21:43:00Z', text: 'They loved the hall! But they want the stage on the east wall.', mine: false,
  thread: [{ from: 'Sophia', mine: false, at: '2026-11-24T21:43:00Z', text: 'They loved the hall! But they want the stage on the east wall.' }], hit: 0,
};
const LATE = 'Running ten minutes late, sorry!';
const MOON = 'About 384,000 km.';
const KEY = 'ck_live_0123456789abcdef';
const REPLY = { from: 'Mia', mine: false, at: '2026-11-25T10:00:00Z', text: 'Okay, see you soon!' };
const TABLE = { from: 'Mia', mine: false, at: '2026-11-25T09:59:00Z', text: 'I got us the table by the window.' };
const SETTLE = 400;   // a step that waits for its card to be whole looks again every 100 ms

/** The app with a fake server behind its session, as app.ts puts it together: events and input reach the tour first. */
// deaf: the server leaves every overheard line dark, as it now and then does.
// key: the host can take a Chesly key in the tour's last step, as the app does; refuses: what the server answers a session
// opened with a key (silent: nothing at all).
function world(opts: { stored?: Record<string, string>; replies?: boolean; whispers?: boolean; holdSplash?: boolean; deaf?: boolean; key?: boolean; refuses?: 'chesly_key' | 'chesly_plan' | 'chesly_down' | 'silent' } = {}) {
  const clock = fakeClock(0);
  const store = new Map(Object.entries(opts.stored ?? {}));
  const written: ClientMessage[] = [];
  const hellos: unknown[] = [];
  const looks: (TourLook | null)[] = [];
  const views: (TourView | null)[] = [];
  const cards: LensCard[] = [];
  const passed: ServerEvent['t'][] = [];
  let splashOver: () => void = () => {};
  const later = (ms: number, events: ServerEvent[]) => clock.after(ms, () => events.forEach((e) => w.deliver(e)));

  /** What the sample inbox answers. */
  function serve(m: ClientMessage): void {
    if (m.t === 'say') {
      if (opts.deaf === true && m.heard === true) return;
      const told = (id: string, text: string): ServerEvent[] => [
        { t: 'catch', kind: 'tell' }, { t: 'heard', text: m.text, final: true }, { t: 'person', person: mia }, { t: 'step', step: 'writing' },
        { t: 'words', text }, { t: 'draft', id, person: mia, text },
      ];
      if (m.text === FOR_ME.G5) later(300, told('d1', LATE));
      else if (m.text === FOR_ME.G8) later(300, told('d2', FOR_ME.G8));
      else if (m.text === FOR_ME.G9) {
        later(300, [{ t: 'catch', kind: 'ask' }, { t: 'heard', text: m.text, final: true }, { t: 'person', person: sophia }, { t: 'step', step: 'reading' },
          { t: 'answer', text: 'They loved it. Stage on the east wall.', person: sophia, source: VENUE }]);
      } else if (m.text === FOR_ME.G12 && m.heard === true) {
        if (opts.whispers === false) return;
        later(300, [{ t: 'whisper', asked: m.text }, { t: 'words', text: 'About' }, { t: 'words', text: MOON }, { t: 'answer', text: MOON, person: null, source: null, quiet: true }]);
      } else if (m.text === FOR_ME.G12) {
        later(300, [{ t: 'catch', kind: 'ask' }, { t: 'heard', text: m.text, final: true }, { t: 'step', step: 'writing' }, { t: 'words', text: MOON }, { t: 'answer', text: MOON, person: null, source: null }]);
      }
    }
    if (m.t === 'send') {
      later(300, [{ t: 'sending', id: m.draft }, { t: 'sent', id: m.draft, at: '2026-11-25T10:00:00Z', sample: true }]);
      if (opts.replies !== false) later(5300, [{ t: 'incoming', person: mia, message: REPLY, gist: null }]);
    }
  }

  const ctl = createController({
    set(card) {
      // The lens shows each card whole at once, unless a test holds it back.
      if (w.settled) ctl.shown();
      w.tour.seen(card);
    },
    settled: () => w.settled,
    redraw: () => undefined,
    restyle: () => undefined,
    hold: () => undefined,
    session: {
      send(m) {
        if (!w.up) return false;
        written.push(m);
        serve(m);
        return true;
      },
      reconnect() {
        const hello = ctl.hello();
        hellos.push(hello);
        if (hello.mode === 'account' && w.refuses !== undefined) {
          if (w.refuses !== 'silent') later(50, [{ t: 'error', kind: w.refuses }]);
          return;
        }
        later(50, [{ t: 'ready', v: 1, mode: hello.mode, listen: ctl.at().listen, voices: 'all' }]);
      },
    },
    hear: () => undefined,
    store: { get: async (k) => store.get(k) ?? '', set: async (k, v) => void store.set(k, v) },
    clock,
    today: () => '2026-11-25',
    zone: 'UTC',
    exit: () => undefined,
    phone: () => undefined,
    scripted: false,
    stays: (c) => w.tour.stays(c),
  });

  const tour = createTour({
    clock,
    store: { get: async (k) => store.get(k) ?? '', set: async (k, v) => void store.set(k, v) },
    keeps: true,
    look: (l) => looks.push(l),
    splash: () => (opts.holdSplash ? new Promise<void>((resolve) => (splashOver = resolve)) : Promise.resolve()),
    put: (c) => ctl.put(c),
    card: () => ctl.card(),
    settled: () => w.settled,
    input: (i) => ctl.input(i, 'tour'),
    say: (text, who) => ctl.say(text, who),
    pass(e) {
      passed.push(e.t);
      ctl.event(e);
    },
    drop: () => void written.push({ t: 'drop' }),
    touring: (on) => ctl.tour(on),
    reschedule: () => ctl.reschedule(),
    listen: () => ctl.at().listen,
    voices: () => 'all',
    setListen: (m) => void ctl.setListen(m),
    setVoices: (m) => void ctl.setVoices(m),
    phone: (v) => views.push(v),
    lensCard: (c) => cards.push(c),
    keep: () => void ctl.keep(),
    online: () => ctl.online(),
    ...(opts.key ? { key: { kept: () => ctl.keyed(), use: (key: string) => void ctl.tourKey(key), back: () => void ctl.tourKey(null) } } : {}),
  });

  const w = {
    clock, store, written, hellos, looks, views, cards, passed, ctl, tour, settled: true, up: true, refuses: opts.refuses,
    splashOver: () => splashOver(),
    deliver(e: ServerEvent) {
      if (!tour.event(e)) ctl.event(e);
    },
    /** A gesture on the glasses. */
    press(i: Input) {
      if (!tour.input(i)) ctl.input(i);
    },
    tap: () => w.press({ t: 'tap' }),
    swipe: () => w.press({ t: 'down' }),
    look: () => looks.at(-1),
    box: () => looks.at(-1)?.box ?? null,
    lines: () => looks.at(-1)?.box?.lines ?? null,
    yard: () => looks.at(-1)?.yard,
    view: () => views.at(-1),
    screen: () => views.at(-1)?.screen,
    card: () => ctl.card(),
    step: () => tour.step(),
    sends: () => written.filter((m) => m.t === 'send'),
    async boot(how: 'stored' | 'fresh' | 'none' = 'stored') {
      await ctl.start();
      ctl.link(true);
      ctl.event({ t: 'ready', v: 1, mode: 'sample', listen: ctl.at().listen, voices: 'all' });
      await tour.start(how);
    },
  };
  return w;
}
type W = ReturnType<typeof world>;

/** Lets the promises that are due run. */
async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

const tourCard = (over: Partial<Extract<Card, { k: 'tour' }>>): Card => ({ k: 'tour', title: '', titleLevel: 2, words: '', wordsLevel: 2, hint: '', ...over });
const prompt = (words: string, more: Partial<Extract<Card, { k: 'tour' }>> = {}) => tourCard({ title: PROMPT.title, words, hint: '', ...more });

/** A fresh first open, walked on the phone to P5 and on into G2. */
async function glasses(opts: Parameters<typeof world>[0] = {}): Promise<W> {
  const w = world(opts);
  await w.boot();
  for (let i = 0; i < 8; i++) w.tour.act();
  w.clock.advance(FADE_IN_MS);
  expect(w.step()).toBe('G2');
  return w;
}

/** On from G2 to the step asked for, each by its own way on. */
async function at(step: string, opts: Parameters<typeof world>[0] = {}): Promise<W> {
  const w = await glasses(opts);
  const order = ['G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8', 'G8b', 'G9', 'G10', 'G11', 'G12'];
  for (const s of order.slice(0, order.indexOf(step))) {
    switch (s) {
      case 'G2': w.clock.advance(6000); break;
      case 'G3': w.tap(); break;
      case 'G4': w.clock.advance(AWAKE_MS); break;
      case 'G5': w.ctl.say(FOR_ME.G5); w.clock.advance(400); break;
      case 'G6': w.clock.advance(SETTLE); w.tap(); w.clock.advance(WINDOW_MS + 400); break;
      case 'G7': w.clock.advance(5000); break;
      case 'G8': w.ctl.say(FOR_ME.G8); w.clock.advance(400); break;
      case 'G8b': w.clock.advance(SETTLE); w.tap(); w.clock.advance(WINDOW_MS + 400 + SENT_ON_MS); break;
      case 'G9': w.ctl.say(FOR_ME.G9); w.clock.advance(400); break;
      case 'G10': w.clock.advance(SETTLE); w.tap(); break;
      case 'G11': w.clock.advance(SOURCE_MS); break;
    }
    expect(w.step()).toBe(order[order.indexOf(s) + 1]);
  }
  return w;
}

describe('how the tour starts', () => {
  it('on a first open: the phone at its splash, the lens through its splash to Waiting, and nothing stored yet', async () => {
    const w = world();
    await w.boot();
    expect(w.views[0]).toMatchObject({ screen: 'P0' });
    expect(w.cards[0]).toBe('splash');
    expect(w.step()).toBe('G1');
    expect(w.card()).toEqual(tourCard({ hint: PROMPT.waiting }));
    expect(w.box()).toEqual({ place: 'corner', lines: CORNER.waiting, level: 4 });
    expect(w.yard()).toEqual(TOUR_FRAMES.idle[0]);
    expect(w.store.get('fidget.tour')).toBeUndefined();
  });

  it('opened with the phone part done: P5 again, and Ready on the lens', async () => {
    const w = world({ stored: { 'fidget.tour': 'phone' } });
    await w.boot();
    expect(w.screen()).toBe('P5');
    expect(w.cards.at(-1)).toBe('live');
    expect(w.lines()).toEqual(CORNER.ready);
    expect(w.card()).toEqual(tourCard({}));
  });

  for (const stored of ['done', 'skipped']) {
    it(`opened with the tour ${stored}: only the splash, then the app's dark lens and its page`, async () => {
      const w = world({ stored: { 'fidget.tour': stored } });
      await w.boot();
      expect(w.step()).toBe('off');
      expect(w.views.filter((v) => v !== null)).toEqual([]);
      expect(w.looks).toEqual([]);
      expect(w.card()).toEqual({ k: 'dark' });
      const msg: ServerEvent = { t: 'catch', kind: 'tell' };
      expect(w.tour.event(msg)).toBe(false);
      expect(w.tour.input({ t: 'tap' })).toBe(false);
    });
  }

  it('lets a new message that came during the splash through once the splash is over, when there is no tour', async () => {
    const w = world({ stored: { 'fidget.tour': 'done' }, holdSplash: true });
    await w.ctl.start();
    w.ctl.link(true);
    const started = w.tour.start('stored');
    await flush();
    w.deliver({ t: 'incoming', person: mia, message: TABLE, gist: null });
    expect(w.card().k).toBe('dark');
    w.splashOver();
    await started;
    expect(w.card().k).toBe('incoming');
  });

  it('walks the phone part one screen a press, stores phone at P5, and the lens says Ready', async () => {
    const w = world();
    await w.boot();
    const screens: string[] = [];
    for (let i = 0; i < 7; i++) {
      w.tour.act();
      screens.push(w.screen()!);
    }
    expect(screens).toEqual(['P1', 'P1b', 'P2', 'P3', 'P3b', 'P4', 'P5']);
    expect(w.cards.slice(-7)).toEqual(['P1', 'P1b', 'P2', 'P3', 'P3b', 'P4', 'live']);
    expect(w.store.get('fidget.tour')).toBe('phone');
    expect(w.lines()).toEqual(CORNER.ready);
    expect(w.card()).toEqual(tourCard({}));
  });

  it('starts the glasses part from P5\'s button: a 300 ms fade, then G2, on the sample inbox, stored as skipped until its end', async () => {
    const w = world({ stored: { 'fidget.key': KEY } });
    await w.boot();
    for (let i = 0; i < 8; i++) w.tour.act();
    expect(w.box()?.level).toBe(1);
    expect(w.yard()).toEqual(TOUR_FRAMES.idleFade[0]);
    w.clock.advance(FADE_IN_MS - 1);
    expect(w.step()).toBe('G1');
    w.clock.advance(1);
    expect(w.step()).toBe('G2');
    expect(w.hellos.at(-1)).toEqual({ mode: 'sample', listen: 'always', zone: 'UTC', arrived: true, suggest: false });
    expect(w.store.get('fidget.tour')).toBe('skipped');
    expect(w.screen()).toBe('watch');
  });

  it('starts the glasses part at a tap on the lens, and the phone jumps to its companion screens', async () => {
    const w = world();
    await w.boot();
    w.tour.act();
    expect(w.screen()).toBe('P1');
    w.tap();
    w.clock.advance(FADE_IN_MS);
    expect(w.step()).toBe('G2');
    expect(w.view()).toEqual({ screen: 'watch', listen: 'always', voices: 'all', says: ['Hi!', ''] });
  });

  it('takes a start asked for during the splash once the splash is over', async () => {
    const w = world({ stored: { 'fidget.tour': 'phone' }, holdSplash: true });
    await w.ctl.start();
    const started = w.tour.start('stored');
    await flush();
    w.tour.act();
    expect(w.step()).toBe('G0');
    w.splashOver();
    await started;
    expect(w.step()).toBe('G2');
  });

  it('ignores speech and gestures other than a tap while it waits on the lens', async () => {
    const w = world();
    await w.boot();
    w.deliver({ t: 'catch', kind: 'tell' });
    expect(w.written.at(-1)).toEqual({ t: 'drop' });
    w.swipe();
    expect(w.press).toBeDefined();
    expect(w.step()).toBe('G1');
    expect(w.card().k).toBe('tour');
  });
});

describe('the glasses part, step by step', () => {
  it('G2 says hi from off stage, bounds in, talks, and goes on by its timer; a tap goes on only once the second line is up', async () => {
    const w = await glasses();
    expect(w.box()).toEqual({ place: 'stage', lines: STAGE.hi, level: 4 });
    expect(w.yard()).toBeNull();
    w.clock.advance(300);
    expect(w.yard()).toEqual(TOUR_FRAMES.helloIn[0]);
    w.clock.advance(900);
    expect(w.lines()).toEqual(STAGE.hello);
    w.tap();
    expect(w.step()).toBe('G2');
    w.clock.advance(2400);
    expect(w.lines()).toEqual(STAGE.talk);
    expect(w.view()?.says).toEqual([...STAGE.talk]);
    w.clock.advance(2399);
    expect(w.step()).toBe('G2');
    w.clock.advance(1);
    expect(w.step()).toBe('G3');
  });

  it('G3 says it, bounds off, goes dark, shows the hint 1.5 s after and peeks at 6 s; a tap wakes him', async () => {
    const w = await at('G3');
    expect(w.lines()).toEqual(STAGE.sight);
    expect(w.screen()).toBe('G3');
    w.clock.advance(2900);
    expect(w.box()?.level).toBe(2);
    w.clock.advance(80);
    expect(w.box()?.level).toBe(0);
    w.clock.advance(80);
    expect(w.box()).toBeNull();
    expect(w.yard()).toBeNull();
    w.clock.advance(1500);
    expect(w.card()).toEqual(tourCard({ hint: PROMPT.temple }));
    w.clock.advance(4500);
    expect(w.yard()).toEqual(TOUR_FRAMES.peek[0]);
    w.tap();
    expect(w.step()).toBe('G4');
  });

  it('G3 goes on with the phone\'s button, and with his name alone', async () => {
    const a = await at('G3');
    a.tour.act();
    expect(a.step()).toBe('G4');
    const b = await at('G3');
    b.deliver({ t: 'wake' });
    expect(b.step()).toBe('G4');
    expect(b.card().k).toBe('tour');
  });

  it('G3\'s help: 15 s after the lens went dark, he says he will tap, and 1.5 s later he does', async () => {
    const w = await at('G3');
    w.clock.advance(3060 + HELP_MS);
    expect(w.box()).toEqual({ place: 'corner', lines: CORNER.shyTap, level: 4 });
    w.clock.advance(HELP_ACT_MS);
    expect(w.step()).toBe('G4');
  });

  it('G4 is the home card as the tour shows it, he lands with a nut, and G5 follows in 3 s', async () => {
    const w = await at('G4');
    expect(w.card()).toEqual(tourCard({ title: 'Fidget', titleLevel: 4, lead: 'Listening.', hint: PROMPT.homeHint }));
    expect(w.lines()).toEqual(CORNER.awake.always);
    // No wake word: the box points on to who is waiting, and never names his name as a way to wake him.
    expect(CORNER.awake.always).toEqual(["A tap shows who's", 'waiting. Or just talk.']);
    expect(w.yard()).toEqual(TOUR_FRAMES.woke[0]);
    w.clock.advance(AWAKE_MS);
    expect(w.step()).toBe('G5');
  });

  it('G5 puts the line to say where the words will land, and goes on at a draft', async () => {
    const w = await at('G5');
    expect(w.card()).toEqual(prompt(FOR_ME.G5));
    expect(w.lines()).toEqual(CORNER.tell.always);
    expect(w.yard()).toEqual(TOUR_FRAMES.hears[0]);
    w.ctl.say(FOR_ME.G5);
    w.clock.advance(400);
    expect(w.step()).toBe('G6');
    expect(w.card()).toMatchObject({ k: 'draft', state: 'waiting' });
  });

  it('G5 goes on from the phone: the line goes in as the wearer would say it, overheard in his voice, so it joins the talk', async () => {
    const w = await at('G5');
    w.tour.act();
    expect(w.written.at(-1)).toEqual({ t: 'say', text: FOR_ME.G5, heard: true, who: 'self' });
    w.clock.advance(400);
    expect(w.step()).toBe('G6');
  });

  it('G5\'s help says it for the wearer after 15 s, but never while he is speaking', async () => {
    const w = await at('G5');
    w.clock.advance(HELP_MS - 2000);
    w.deliver({ t: 'heard', text: 'Tell Mia', final: false });
    w.clock.advance(2000);
    expect(w.lines()).toEqual(CORNER.tell.always);
    w.clock.advance(QUIET_MS - 2000);
    expect(w.lines()).toEqual(CORNER.shySay);
    w.clock.advance(HELP_ACT_MS);
    expect(w.written.at(-1)).toEqual({ t: 'say', text: FOR_ME.G5, heard: true, who: 'self' });
  });

  it('G5 shows a question\'s answer, says the line on top is wanted, and brings the prompt back when it has gone', async () => {
    const w = await at('G5');
    w.deliver({ t: 'catch', kind: 'ask' });
    w.deliver({ t: 'answer', text: MOON, person: null, source: null });
    expect(w.card().k).toBe('answer');
    expect(w.lines()).toEqual(CORNER.question);
    w.clock.advance(10_000);
    expect(w.card()).toEqual(prompt(FOR_ME.G5));
    expect(w.lines()).toEqual(CORNER.tell.always);
  });

  it('G5 lets no whisper in, and an error says so and goes on to G9 3 s later', async () => {
    const w = await at('G5');
    w.deliver({ t: 'whisper', asked: 'How far away is the moon?' });
    expect(w.card()).toEqual(prompt(FOR_ME.G5));
    w.deliver({ t: 'error', kind: 'engine' });
    expect(w.lines()).toEqual(CORNER.away);
    w.clock.advance(3000);
    expect(w.step()).toBe('G9');
  });

  it('G6 waits for the draft to be whole on the lens before it says the promise', async () => {
    const w = await at('G5');
    w.settled = false;
    w.ctl.say(FOR_ME.G5);
    w.clock.advance(400 + SETTLE);
    expect(w.step()).toBe('G6');
    expect(w.lines()).toEqual(CORNER.tell.always);
    expect(w.yard()?.x).toBe(SPOT.home);
    w.settled = true;
    w.clock.advance(100);
    expect(w.lines()).toEqual(CORNER.promise);
  });

  it('G6 says the promise once the draft is whole, hops over to point, and a tap sends it on the sample inbox', async () => {
    const w = await at('G6');
    expect(w.lines()).toEqual(CORNER.promise);
    w.clock.advance(170 * 6);
    expect(w.yard()?.x).toBe(SPOT.draft);
    expect(w.screen()).toBe('G6');
    w.tap();
    expect(w.card()).toMatchObject({ k: 'draft', state: 'window' });
    w.clock.advance(WINDOW_MS);
    expect(w.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
    w.clock.advance(400);
    expect(w.step()).toBe('G7');
    expect(w.yard()?.x).toBe(SPOT.home);
  });

  for (const step of ['G6', 'G8b'] as const) {
    it(`${step}: the wearer's "send it" reaches the controller and starts the same window as the tap, on the sample inbox`, async () => {
      const w = await at(step);
      w.clock.advance(SETTLE);
      const draft = w.card();
      expect(draft).toMatchObject({ k: 'draft', state: 'waiting' });
      const id = draft.k === 'draft' ? draft.id ?? '' : '';
      const before = w.sends().length;
      expect(w.tour.event({ t: 'sendit', id })).toBe(false);
      w.deliver({ t: 'sendit', id });
      expect(w.card()).toMatchObject({ k: 'draft', state: 'window' });
      w.clock.advance(WINDOW_MS);
      expect(w.sends().slice(before)).toEqual([{ t: 'send', draft: id }]);
      expect(w.ctl.hello()).toMatchObject({ mode: 'sample' });
      w.clock.advance(400 + (step === 'G8b' ? SENT_ON_MS : 0));
      expect(w.step()).toBe(step === 'G6' ? 'G7' : 'G9');
    });
  }

  it('a "send it" for another draft, or before the draft is whole, starts nothing', async () => {
    const w = await at('G6');
    w.settled = false;
    w.deliver({ t: 'sendit', id: 'd1' });
    w.deliver({ t: 'sendit', id: 'd9' });
    w.settled = true;
    w.deliver({ t: 'sendit', id: 'd9' });
    w.clock.advance(WINDOW_MS + 400);
    expect(w.card()).toMatchObject({ k: 'draft', state: 'waiting' });
    expect(w.step()).toBe('G6');
  });

  it('holds the line that answers a message with the line\'s other events, where the tour holds them, and passes an asked new message where it hears', async () => {
    const w = await at('G7');
    expect(w.tour.event({ t: 'replying', person: { name: 'Mia Korhonen', network: 'whatsapp', chat: 's_mia', others: 0 }, message: { from: 'Mia', mine: false, at: '', text: 'Are you on your way?' } })).toBe(true);
    const v = await at('G9');
    expect(v.tour.event({ t: 'incoming', person: { name: 'Mia Korhonen', network: 'whatsapp', chat: 's_mia', others: 0 }, message: { from: 'Mia', mine: false, at: '', text: 'Are you on your way?' }, gist: null, asked: true })).toBe(false);
  });

  it('G6 sends from the phone\'s button, and from its help after 15 s', async () => {
    const a = await at('G6');
    a.clock.advance(SETTLE);
    a.tour.act();
    a.clock.advance(WINDOW_MS + 400);
    expect(a.step()).toBe('G7');
    const b = await at('G6');
    b.clock.advance(HELP_MS);
    expect(b.lines()).toEqual(CORNER.shyTap);
    b.clock.advance(HELP_ACT_MS + WINDOW_MS + 400);
    expect(b.step()).toBe('G7');
  });

  it('G6: a swipe drops it and asks again in G5 once; the second time the tour goes on to G9', async () => {
    const w = await at('G6');
    w.clock.advance(SETTLE);
    w.swipe();
    expect(w.lines()).toEqual(CORNER.again);
    w.clock.advance(2300);
    expect(w.step()).toBe('G5');
    w.ctl.say(FOR_ME.G5);
    w.clock.advance(400 + SETTLE);
    w.swipe();
    expect(w.lines()).toEqual(CORNER.dropped);
    w.clock.advance(2300);
    expect(w.step()).toBe('G9');
    expect(w.sends()).toEqual([]);
  });

  it('G7 keeps the sent card until Mia writes back, 5 s after the send', async () => {
    const w = await at('G7');
    expect(w.lines()).toEqual(CORNER.sent);
    expect(w.card().k).toBe('sent');
    w.clock.advance(4600);
    expect(w.card().k).toBe('sent');
    w.clock.advance(400);
    expect(w.step()).toBe('G8');
    expect(w.card()).toMatchObject({ k: 'incoming', message: REPLY });
  });

  it('G7 takes a message that comes in its first 4 s for another, holds it, and shows her reply', async () => {
    const w = await at('G7');
    w.clock.advance(1000);
    w.deliver({ t: 'incoming', person: mia, message: TABLE, gist: null });
    expect(w.card().k).toBe('sent');
    w.clock.advance(4000);
    expect(w.step()).toBe('G8');
    expect(w.card()).toMatchObject({ k: 'incoming', message: REPLY });
  });

  it('G7 uses Mia\'s new message held from earlier when no reply comes in 8 s, and says she is quiet when there is none', async () => {
    const a = await glasses({ replies: false });
    a.deliver({ t: 'incoming', person: mia, message: TABLE, gist: null });
    expect(a.card().k).not.toBe('incoming');
    a.clock.advance(6000);
    a.tap();
    a.clock.advance(AWAKE_MS);
    a.ctl.say(FOR_ME.G5);
    a.clock.advance(400 + SETTLE);
    a.tap();
    a.clock.advance(WINDOW_MS + 400);
    expect(a.step()).toBe('G7');
    a.clock.advance(REPLY_WAIT_MS);
    expect(a.step()).toBe('G8');
    expect(a.card()).toMatchObject({ k: 'incoming', message: TABLE });

    const b = await at('G7', { replies: false });
    b.clock.advance(REPLY_WAIT_MS);
    expect(b.lines()).toEqual(CORNER.quiet);
    b.clock.advance(2500);
    expect(b.step()).toBe('G9');
  });

  it('G8 keeps her message up until the wearer answers, and goes on at the draft to her', async () => {
    const w = await at('G8');
    expect(w.lines()).toEqual(CORNER.incoming.always);
    w.clock.advance(14_000);
    expect(w.card().k).toBe('incoming');
    w.ctl.say(FOR_ME.G8);
    w.clock.advance(400);
    expect(w.step()).toBe('G8b');
  });

  it('G8 tells the server her card is still up for as long as it holds it, so a bare answer goes to her', async () => {
    const w = await at('G8');
    const keeps = () => w.written.filter((m) => m.t === 'keep').length;
    expect(keeps()).toBe(1);
    w.clock.advance(14_000);
    expect(keeps()).toBe(1 + Math.floor(14_000 / KEEP_MS));
    expect(KEEP_MS).toBeLessThan(8_000);   // her card counts as up on the server for her message's time to read, at least 8 s
    w.ctl.say(FOR_ME.G8);
    w.clock.advance(400);
    expect(w.step()).toBe('G8b');
    const was = keeps();
    w.clock.advance(20_000);
    expect(keeps()).toBe(was);
  });

  it('G8 answers from the phone, swipes from the phone, and answers by itself after 15 s', async () => {
    const a = await at('G8');
    a.tour.act();
    expect(a.written.at(-1)).toEqual({ t: 'say', text: FOR_ME.G8, heard: true, who: 'self' });
    const b = await at('G8');
    b.tour.second();
    expect(b.lines()).toEqual(CORNER.later);
    b.clock.advance(2500);
    expect(b.step()).toBe('G9');
    const c = await at('G8');
    c.clock.advance(HELP_MS);
    expect(c.lines()).toEqual(CORNER.shyAnswer);
    c.clock.advance(HELP_ACT_MS + 400);
    expect(c.step()).toBe('G8b');
  });

  it('G8b: the same as before, a tap and it goes, and G9 2 s after the sent card', async () => {
    const w = await at('G8b');
    expect(w.lines()).toEqual(CORNER.same);
    w.clock.advance(SETTLE);
    w.tour.act();
    w.clock.advance(WINDOW_MS + 400);
    expect(w.card().k).toBe('sent');
    w.clock.advance(SENT_ON_MS);
    expect(w.step()).toBe('G9');
  });

  it('holds the reply her second message brings, and never lets it on the lens', async () => {
    const w = await at('G9');
    w.clock.advance(6000);
    expect(w.passed).not.toContain('incoming');
    expect(w.card().k).not.toBe('incoming');
  });

  it('G9 asks about a message and goes on at an answer with its source; from the phone too, and by itself after 15 s', async () => {
    const a = await at('G9');
    expect(a.card()).toEqual(prompt(FOR_ME.G9));
    expect(a.lines()).toEqual(CORNER.ask);
    a.ctl.say(FOR_ME.G9);
    a.clock.advance(400);
    expect(a.step()).toBe('G10');
    const b = await at('G9');
    b.tour.act();
    b.clock.advance(400);
    expect(b.step()).toBe('G10');
    const c = await at('G9');
    c.clock.advance(HELP_MS);
    expect(c.lines()).toEqual(CORNER.shySay);
    c.clock.advance(HELP_ACT_MS + 400);
    expect(c.step()).toBe('G10');
  });

  it('G9: a message instead says to swipe it first; nothing found asks for the line on top', async () => {
    const w = await at('G9');
    const sent = w.sends().length;
    w.ctl.say(FOR_ME.G5);
    w.clock.advance(400);
    expect(w.lines()).toEqual(CORNER.message);
    w.swipe();
    w.clock.advance(2300);
    expect(w.card()).toEqual(prompt(FOR_ME.G9));
    w.deliver({ t: 'catch', kind: 'ask' });
    w.deliver({ t: 'notfound', person: sophia });
    expect(w.lines()).toEqual(CORNER.notFound);
    expect(w.sends()).toHaveLength(sent);
  });

  it('G10 points at its hint once the answer is whole, keeps it up, and a tap opens her message', async () => {
    const w = await at('G10');
    w.clock.advance(SETTLE);
    expect(w.lines()).toEqual(CORNER.where);
    w.clock.advance(12_000);
    expect(w.card().k).toBe('answer');
    w.tap();
    expect(w.step()).toBe('G11');
    expect(w.card().k).toBe('source');
    expect(w.box()).toBeNull();
  });

  it('G10 shows the one gesture it teaches, tap: the message, even when she has another chat, and he points at it', async () => {
    const w = await at('G9');
    w.deliver({ t: 'catch', kind: 'ask' });
    w.deliver({ t: 'answer', text: 'The old boathouse on Rantatie, doors at seven.', person: { ...sophia, others: 1 }, source: VENUE });
    expect(w.step()).toBe('G10');
    expect(w.card()).toMatchObject({ k: 'answer', person: { ...sophia, others: 0 } });
    const from = w.looks.length;
    w.clock.advance(SETTLE + 2000);
    expect(w.lines()).toEqual(CORNER.where);
    expect(w.looks.slice(from).some((l) => l?.yard?.x !== undefined && l.yard.x !== SPOT.home)).toBe(true);
  });

  it('G10 opens her message from the phone and from its help; a swipe goes on to G12', async () => {
    const a = await at('G10');
    a.tour.act();
    expect(a.step()).toBe('G11');
    const b = await at('G10');
    b.clock.advance(HELP_MS + HELP_ACT_MS);
    expect(b.step()).toBe('G11');
    const c = await at('G10');
    c.swipe();
    expect(c.step()).toBe('G12');
  });

  it('G11 shows her message for 5 s, or until a tap, then G12', async () => {
    const a = await at('G11');
    a.clock.advance(SOURCE_MS);
    expect(a.step()).toBe('G12');
    const b = await at('G11');
    b.tap();
    expect(b.step()).toBe('G12');
    expect(b.card()).toEqual(prompt(FOR_ME.G12, { whispers: true }));
  });

  it('G12 whispers what the wearer asks with no name, says the promise, and the bye follows once it has gone', async () => {
    const w = await at('G12');
    expect(w.lines()).toEqual(CORNER.anything.always);
    w.ctl.say(FOR_ME.G12, 'self');
    w.clock.advance(400);
    expect(w.card()).toMatchObject({ k: 'whisper', state: 'whole' });
    expect(w.lines()).toEqual(CORNER.whisper.always);
    expect(w.screen()).toBe('G12w');
    w.clock.advance(6000 + 160);
    expect(w.step()).toBe('G14');
  });

  it('G12 tells the server her message is closed, so a whisper may come while it would still count as up', async () => {
    const w = await at('G11');
    w.written.length = 0;
    w.tap();
    expect(w.step()).toBe('G12');
    expect(w.written).toEqual([{ t: 'drop' }]);
  });

  it('frees the lens on the server when it holds a new message over its own card, but never while something of his is up', async () => {
    const w = await at('G12');
    w.written.length = 0;
    w.deliver({ t: 'incoming', person: mia, message: REPLY, gist: null });
    expect(w.card().k).toBe('tour');
    expect(w.written).toEqual([{ t: 'drop' }]);
    w.ctl.say(FOR_ME.G12, 'self');
    w.clock.advance(320);
    expect(w.card().k).toBe('whisper');
    w.written.length = 0;
    w.deliver({ t: 'incoming', person: mia, message: TABLE, gist: null });
    expect(w.written).toEqual([]);
  });

  it('G12 asks it from the phone as overheard, so a whisper comes', async () => {
    const w = await at('G12');
    w.tour.act();
    expect(w.written.at(-1)).toEqual({ t: 'say', text: FOR_ME.G12, heard: true, who: 'self' });
  });

  it('G12 waits 12 s, then a friend asks it, and the whisper shows that it does not matter who asks', async () => {
    const w = await at('G12');
    w.clock.advance(ASK_WAIT_MS);
    expect(w.lines()).toEqual(CORNER.friend);
    // The wearer's remark first, overheard, so the friend's question answers it: said out of nowhere, half a minute
    // after the wearer last spoke, the judge reads a friend's question as no part of the talk.
    w.clock.advance(HELP_ACT_MS);
    expect(w.written.at(-1)).toEqual({ t: 'say', text: FRIEND.lead, heard: true, who: 'self' });
    expect(FRIEND.lead).toBe('Look how bright the moon is tonight.');
    w.clock.advance(FRIEND_LEAD_MS);
    expect(w.written.at(-1)).toEqual({ t: 'say', text: FOR_ME.G12, heard: true, who: 'other' });
  });

  it('G12 goes on to the bye when the friend\'s line brings nothing', async () => {
    const w = await at('G12', { whispers: false });
    w.clock.advance(ASK_WAIT_MS + HELP_ACT_MS + FRIEND_LEAD_MS + FRIEND_WAIT_MS - 1);
    expect(w.step()).toBe('G12');
    w.clock.advance(1);
    expect(w.step()).toBe('G14');
  });

  it('G12: a tap keeps the whisper as an answer, a swipe shows he would be quiet but writes no hush', async () => {
    const a = await at('G12');
    a.ctl.say(FOR_ME.G12, 'self');
    a.clock.advance(400);
    a.tap();
    expect(a.card()).toMatchObject({ k: 'answer', done: true });
    const b = await at('G12');
    b.ctl.say(FOR_ME.G12, 'self');
    b.clock.advance(400);
    b.swipe();
    expect(b.card()).toMatchObject({ k: 'whisper', state: 'hushed' });
    expect(b.written.filter((m) => m.t === 'hush')).toEqual([]);
    b.clock.advance(1200 + 160);
    expect(b.step()).toBe('G14');
  });

  it('in hold to talk types every line it says for the wearer, since only a held line is heard there', async () => {
    const w = await at('G5', { stored: { 'fidget.listen': 'hold' } });
    w.tour.act();
    expect(w.written.at(-1)).toEqual({ t: 'say', text: FOR_ME.G5 });
  });

  it('G12 in hold to talk: the prompt to hold, and the line typed for him after 12 s, answered in the full card', async () => {
    const w = await at('G12', { stored: { 'fidget.listen': 'hold' } });
    expect(w.card()).toEqual(prompt(FOR_ME.G12, { title: PROMPT.holdTitle }));
    expect(w.lines()).toEqual(CORNER.anything.hold);
    expect(w.screen()).toBe('G12');
    w.clock.advance(ASK_WAIT_MS + HELP_ACT_MS);
    expect(w.written.at(-1)).toEqual({ t: 'say', text: FOR_ME.G12 });
    w.clock.advance(400);
    expect(w.card()).toMatchObject({ k: 'answer', done: true });
    // He answered in the full card: the box says what is true of hold to talk, with no whisper and no quiet.
    expect(w.lines()).toEqual(CORNER.whisper.hold);
    expect(CORNER.whisper.hold).toEqual(['Hold, ask, and I', 'answer. Any time.']);
    expect(w.view()).toMatchObject({ screen: 'G12w', listen: 'hold' });
  });

  it('G14 says bye, waves, fades, gives the lens back, comes back to the wearer\'s key and stores done', async () => {
    const w = await at('G12', { stored: { 'fidget.key': KEY } });
    w.ctl.say(FOR_ME.G12, 'self');
    w.clock.advance(300 + 6000);   // its words come 300 ms after the line, and it stays 6 s
    expect(w.step()).toBe('G14');
    // the card's lines empty first, then he says bye
    expect(w.lines()).toEqual(CORNER.whisper.always);
    w.clock.advance(500);
    expect(w.lines()).toEqual(CORNER.bye.always);
    expect(w.screen()).toBe('G14');
    w.clock.advance(3000);
    expect(w.box()?.level).toBe(1);
    w.clock.advance(150);
    expect(w.box()?.level).toBe(0);
    w.clock.advance(600);
    expect(w.step()).toBe('off');
    expect(w.look()).toBeNull();
    expect(w.store.get('fidget.tour')).toBe('done');
    expect(w.hellos.at(-1)).toMatchObject({ mode: 'account', cheslyKey: KEY });
    // The tour is over: the phone keeps its last screen with no glasses tag and no End tour, and Done gives the page back.
    expect(w.view()).toMatchObject({ screen: 'G14', done: true });
    w.tour.act();
    expect(w.view()).toBeNull();
  });

  it('once the tour is over, End tour acts as Done: the page comes back and done stays stored', async () => {
    const w = await at('G12');
    w.ctl.say(FOR_ME.G12, 'self');
    w.clock.advance(300 + 6000 + 4500);
    expect(w.step()).toBe('off');
    w.tour.end();
    expect(w.view()).toBeNull();
    expect(w.store.get('fidget.tour')).toBe('done');
  });
});

describe('a second tour in the same page', () => {
  it('starts again from its first phone screen, with nothing left of the tour before', async () => {
    const w = await at('G6');
    w.swipe();
    w.clock.advance(3000);
    expect(w.step()).toBe('G5');   // the first swipe in G6 asks again
    w.tour.end();
    await w.tour.start('fresh');
    expect(w.tour.phoneStep()).toBe('P0');
    expect(w.step()).toBe('G1');
    for (let i = 0; i < 8; i++) w.tour.act();
    w.clock.advance(FADE_IN_MS + 6000);
    w.tap();
    w.clock.advance(AWAKE_MS);
    w.ctl.say(FOR_ME.G5);
    w.clock.advance(400 + SETTLE);
    expect(w.step()).toBe('G6');
    w.swipe();
    w.clock.advance(3000);
    expect(w.step()).toBe('G5');   // and so does the first swipe of this tour: the count began again
  });
});

describe('when the help or the link lets a step down', () => {
  it('says the help\'s line typed when the overheard one brought nothing, and the step goes on', async () => {
    const w = await at('G5', { deaf: true });
    w.clock.advance(HELP_MS + HELP_ACT_MS);
    expect(w.written.at(-1)).toEqual({ t: 'say', text: FOR_ME.G5, heard: true, who: 'self' });
    w.clock.advance(HELP_RETRY_MS - 1);
    expect(w.step()).toBe('G5');
    w.clock.advance(1);
    expect(w.written.at(-1)).toEqual({ t: 'say', text: FOR_ME.G5 });
    w.clock.advance(400);
    expect(w.step()).toBe('G6');
  });

  it('types nothing more once the overheard line was heard', async () => {
    const w = await at('G5');
    w.tour.act();
    w.clock.advance(HELP_RETRY_MS + 1000);
    expect(w.written.filter((m) => m.t === 'say')).toEqual([{ t: 'say', text: FOR_ME.G5, heard: true, who: 'self' }]);
  });

  it('goes on with "That one got away" when a line for the wearer cannot be sent', async () => {
    const w = await at('G5');
    w.up = false;
    w.tour.act();
    expect(w.lines()).toEqual(CORNER.away);
    w.clock.advance(AWAY_MS);
    expect(w.step()).toBe('G14');
  });

  it('does not wait in a step that needs the server while the link is down', async () => {
    const w = await at('G3');
    w.ctl.link(false);
    w.clock.advance(5000);   // the offline card came while the lens was the tour's: G3 goes on all the same
    w.tap();
    expect(w.step()).toBe('G4');
    w.clock.advance(AWAKE_MS);
    expect(w.lines()).toEqual(CORNER.away);
    w.clock.advance(AWAY_MS);
    expect(w.step()).toBe('G14');
  });
});

describe('skip, end, again, a pause and the network', () => {
  it('Skip on a phone screen stores skipped, darkens the lens and gives the page back', async () => {
    const w = world();
    await w.boot();
    w.tour.act();
    w.tour.end();
    expect(w.store.get('fidget.tour')).toBe('skipped');
    expect(w.view()).toBeNull();
    expect(w.look()).toBeNull();
    expect(w.card()).toEqual({ k: 'dark' });
    expect(w.step()).toBe('off');
  });

  it('End tour in the glasses part stores skipped, cuts the lens to dark and goes back to the wearer\'s key', async () => {
    const w = await at('G8', { stored: { 'fidget.key': KEY } });
    w.tour.end();
    expect(w.store.get('fidget.tour')).toBe('skipped');
    expect(w.card()).toEqual({ k: 'dark' });
    expect(w.look()).toBeNull();
    expect(w.hellos.at(-1)).toMatchObject({ mode: 'account' });
    expect(w.tour.input({ t: 'tap' })).toBe(false);
  });

  it('Show me around again goes straight to G2 with the companion screens and leaves fidget.tour as it was', async () => {
    const w = world({ stored: { 'fidget.tour': 'done' } });
    await w.boot();
    w.tour.again();
    expect(w.step()).toBe('G2');
    expect(w.screen()).toBe('watch');
    w.tour.end();
    expect(w.store.get('fidget.tour')).toBe('done');
  });

  it('pauses when the glasses come off, and starts the step again from its first line when they are back', async () => {
    const w = await at('G5');
    w.clock.advance(10_000);
    w.press({ t: 'worn', on: false });
    w.clock.advance(HELP_MS);
    expect(w.lines()).toEqual(CORNER.tell.always);
    w.press({ t: 'worn', on: true });
    w.clock.advance(HELP_MS - 1);
    expect(w.lines()).toEqual(CORNER.tell.always);
    w.clock.advance(1);
    expect(w.lines()).toEqual(CORNER.shySay);
  });

  it('pauses when the app goes to the back, and G2 starts again from its call when it comes back', async () => {
    const w = await glasses();
    w.clock.advance(4000);
    w.press({ t: 'front', on: false });
    w.clock.advance(10_000);
    expect(w.step()).toBe('G2');
    w.press({ t: 'front', on: true });
    expect(w.lines()).toEqual(STAGE.hi);
    w.clock.advance(6000);
    expect(w.step()).toBe('G3');
  });

  it('with the sample inbox resting, says so and ends with the bye; fidget.tour goes back to phone', async () => {
    const w = world({ stored: { 'fidget.tour': 'phone' } });
    await w.boot();
    w.tour.act();
    w.clock.advance(FADE_IN_MS + 6000);
    w.tap();
    w.clock.advance(AWAKE_MS);
    w.deliver({ t: 'error', kind: 'off' });
    expect(w.lines()).toEqual(CORNER.away);
    w.clock.advance(3000);
    expect(w.step()).toBe('G14');
    w.clock.advance(5000);
    expect(w.store.get('fidget.tour')).toBe('phone');
  });

  it('ends a line the wearer starts in a step that does not hear', async () => {
    const w = await at('G4');
    w.deliver({ t: 'catch', kind: 'tell' });
    w.deliver({ t: 'draft', id: 'dx', person: mia, text: LATE });
    expect(w.written.at(-1)).toEqual({ t: 'drop' });
    expect(w.card().k).toBe('tour');
  });
});

describe('nothing real is sent', () => {
  const walk = async (by: 'gestures' | 'phone' | 'help') => {
    const w = await glasses({ stored: { 'fidget.key': KEY } });
    const go = (glass: () => void, phone: () => void, wait = 0) => (by === 'gestures' ? glass() : by === 'phone' ? phone() : w.clock.advance(wait));
    w.clock.advance(6000);
    go(() => w.tap(), () => w.tour.act(), 3060 + HELP_MS + HELP_ACT_MS);
    w.clock.advance(AWAKE_MS);
    go(() => w.ctl.say(FOR_ME.G5), () => w.tour.act(), HELP_MS + HELP_ACT_MS);
    w.clock.advance(400 + SETTLE);
    go(() => w.tap(), () => w.tour.act(), HELP_MS + HELP_ACT_MS);
    w.clock.advance(WINDOW_MS + 400 + 5000);
    go(() => w.ctl.say(FOR_ME.G8), () => w.tour.act(), HELP_MS + HELP_ACT_MS);
    w.clock.advance(400 + SETTLE);
    go(() => w.tap(), () => w.tour.act(), HELP_MS + HELP_ACT_MS);
    w.clock.advance(WINDOW_MS + 400 + SENT_ON_MS);
    go(() => w.ctl.say(FOR_ME.G9), () => w.tour.act(), HELP_MS + HELP_ACT_MS);
    w.clock.advance(400 + SETTLE);
    go(() => w.tap(), () => w.tour.act(), HELP_MS + HELP_ACT_MS);
    w.clock.advance(SOURCE_MS);
    go(() => w.ctl.say(FOR_ME.G12, 'self'), () => w.tour.act(), ASK_WAIT_MS + HELP_ACT_MS);
    w.clock.advance(400 + 6000 + 160 + 4000);
    w.tour.act();
    w.clock.advance(60_000);
    return w;
  };

  for (const by of ['gestures', 'phone', 'help'] as const) {
    it(`walks the whole tour by ${by === 'help' ? 'its help alone' : by}: two sends, each on the sample inbox, no hush, nothing kept or counted`, async () => {
      const w = await walk(by);
      expect(w.step()).toBe('off');
      expect(w.store.get('fidget.tour')).toBe('done');
      expect(w.sends()).toEqual([{ t: 'send', draft: 'd1' }, { t: 'send', draft: 'd2' }]);
      expect(w.written.filter((m) => m.t === 'hush')).toEqual([]);
      // every send went over a session that the tour had put on the sample inbox
      expect(w.hellos.slice(0, 1)).toEqual([{ mode: 'sample', listen: 'always', zone: 'UTC', arrived: true, suggest: false }]);
      expect(w.hellos.at(-1)).toMatchObject({ mode: 'account', cheslyKey: KEY });
      expect([...w.store.keys()].filter((k) => k.startsWith('fidget.trail') || k.startsWith('fidget.sent'))).toEqual([]);
      expect(w.view()).toBeNull();
    });
  }

  it('sends nothing for any phone button pressed on any screen, from the first phone screen on, beyond the tour\'s two sends to the sample inbox', async () => {
    const w = world();
    await w.boot();
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      seen.add(w.tour.phoneStep() ?? w.step());
      w.tour.act();
      w.tour.second();
      w.clock.advance(500);
    }
    expect([...seen].filter((s) => s.startsWith('P'))).toEqual(['P0', 'P1', 'P1b', 'P2', 'P3', 'P3b', 'P4', 'P5']);
    expect(w.sends().length).toBeLessThanOrEqual(2);
    expect(w.sends().every((m) => m.t === 'send' && (m.draft === 'd1' || m.draft === 'd2'))).toBe(true);
  });
});

describe('the speech box', () => {
  it('is as wide as the widest line each place holds, with the room of a chat card on both sides, right-aligned at x 568 in the corner', () => {
    const measure = { width: (t: string) => [...t].length * 8, lines: () => 1 };
    const boxes = sayBoxes(measure);
    const corner = Math.max(...Object.values(CORNER).flatMap((v) => (Array.isArray(v) ? [v] : Object.values(v))).flat().map((l) => l.length));
    expect(boxes.corner).toEqual({ x: 568 - (corner * 8 + 2 * (5 + 16)), y: 146, w: corner * 8 + 2 * (5 + 16), h: 64 });
    expect(boxes.stage).toMatchObject({ x: 228, y: 110, h: 64 });
  });
});

describe('G13: his own messages, with a Chesly key pasted on the phone', () => {
  const TOUR_HELLO = { mode: 'sample', listen: 'always', zone: 'UTC', arrived: true, suggest: false };
  const POSE = 430;

  /** G12's whisper has come and gone: where the tour goes next. */
  async function past12(opts: Parameters<typeof world>[0] = {}): Promise<W> {
    const w = await at('G12', opts);
    w.ctl.say(FOR_ME.G12, 'self');
    w.clock.advance(300 + 6000);
    return w;
  }

  it('comes after G12 where the host can take a key and none is kept: he lifts the Chesly mark, says it in two lines, and the phone asks for the key', async () => {
    const w = await past12({ key: true });
    expect(w.step()).toBe('G13');
    expect(w.card()).toEqual(tourCard({ hint: PROMPT.skip }));
    expect(PROMPT.skip).toBe('tap: skip');
    expect(w.lines()).toEqual(CORNER.key);
    expect(w.yard()).toEqual(TOUR_FRAMES.raise[0]);
    expect(w.view()).toMatchObject({ screen: 'G13', key: { state: 'idle', problem: 'none' } });
    expect(w.cards.at(-1)).toBe('live');
    w.clock.advance(POSE);
    expect(w.yard()).toEqual(TOUR_FRAMES.raise[1]);
    w.clock.advance(KEY_HOW_MS - POSE);
    expect(w.lines()).toEqual(CORNER.keyHow);
    // three passes, then he holds it up: no motion without an end
    w.clock.advance(6 * POSE);
    expect(w.yard()).toEqual(TOUR_FRAMES.raise[1]);
    const looks = w.looks.length;
    w.clock.advance(20_000);
    expect(w.looks.length).toBe(looks);
    // the session is still the tour's own, on the sample inbox
    expect(w.hellos.at(-1)).toEqual(TOUR_HELLO);
  });

  it('is not there with a key kept already, nor where the host has none of this', async () => {
    const kept = await past12({ key: true, stored: { 'fidget.key': KEY } });
    expect(kept.step()).toBe('G14');
    const none = await past12();
    expect(none.step()).toBe('G14');
  });

  it('is passed by a tap, a swipe or the phone\'s Skip: the bye, with no key kept and the tour done', async () => {
    for (const pass of [(w: W) => w.tap(), (w: W) => w.swipe(), (w: W) => w.tour.second()]) {
      const w = await past12({ key: true });
      pass(w);
      expect(w.step()).toBe('G14');
      w.clock.advance(500);
      expect(w.lines()).toEqual(CORNER.bye.always);
      w.clock.advance(4000);
      expect(w.step()).toBe('off');
      await flush();
      expect(w.store.get('fidget.tour')).toBe('done');
      expect(w.store.get('fidget.key') ?? '').toBe('');
      expect(w.hellos.at(-1)).toMatchObject({ mode: 'sample' });
      expect(w.hellos.at(-1)).not.toHaveProperty('cheslyKey');
    }
  });

  it('waits a minute and a half with nothing typed, then says bye; typing begins the wait again', async () => {
    const w = await past12({ key: true });
    w.clock.advance(KEY_WAIT_MS - 1000);
    expect(w.step()).toBe('G13');
    w.tour.typing();
    w.clock.advance(KEY_WAIT_MS - 1000);
    expect(w.step()).toBe('G13');
    w.clock.advance(1000);
    expect(w.step()).toBe('G14');
  });

  it('tries a key that looks like one in one new session on his own inbox, and one that does not look like one not at all', async () => {
    const w = await past12({ key: true });
    const before = w.hellos.length;
    w.tour.key('not a key');
    expect(w.hellos.length).toBe(before);
    expect(w.view()).toMatchObject({ key: { state: 'idle' } });
    w.tour.key(`  ${KEY}\n`);
    expect(w.hellos.length).toBe(before + 1);
    expect(w.hellos.at(-1)).toMatchObject({ mode: 'account', cheslyKey: KEY });
    expect(w.view()).toMatchObject({ screen: 'G13', key: { state: 'checking', problem: 'none' } });
    // he holds the mark up and says nothing while it is tried; a tap or Skip passes nothing now, and the hint has gone
    expect(w.box()).toBeNull();
    expect(w.card()).toEqual(tourCard({}));
    expect(w.yard()).toEqual(TOUR_FRAMES.raise[1]);
    w.tap();
    w.tour.second();
    w.tour.key(KEY);
    expect(w.step()).toBe('G13');
    expect(w.hellos.length).toBe(before + 1);
  });

  it('a key that works: his line, then the bye, and the tour ends on his own inbox with the key kept', async () => {
    const w = await past12({ key: true });
    const before = w.hellos.length;
    w.tour.key(KEY);
    w.clock.advance(50);
    expect(w.lines()).toEqual(CORNER.keyIn);
    expect(w.view()).toMatchObject({ screen: 'G13', key: { state: 'in' } });
    expect(w.card()).toEqual(tourCard({}));   // nothing is left to pass: the hint has gone
    w.clock.advance(KEY_IN_MS);
    expect(w.step()).toBe('G14');
    w.clock.advance(500);
    expect(w.lines()).toEqual(CORNER.bye.always);
    w.clock.advance(4000);
    expect(w.step()).toBe('off');
    await flush();
    expect(w.store.get('fidget.tour')).toBe('done');
    expect(w.store.get('fidget.key')).toBe(KEY);
    // one new session for the key, and none after it: the tour's end changes nothing of it
    expect(w.hellos.length).toBe(before + 1);
    expect(w.ctl.hello()).toMatchObject({ mode: 'account', cheslyKey: KEY });
    expect(w.view()).toMatchObject({ screen: 'G14', done: true });
  });

  for (const [refuses, problem, lines] of [['chesly_key', 'refused', CORNER.keyNo], ['chesly_plan', 'plan', CORNER.keyNo], ['chesly_down', 'down', CORNER.keyDown]] as const) {
    it(`a key the server answers with ${refuses}: his line, the phone says why, no error card, and the tour's sample session is back`, async () => {
      const w = await past12({ key: true, refuses });
      w.tour.key(KEY);
      w.clock.advance(50);
      expect(w.step()).toBe('G13');
      expect(w.lines()).toEqual(lines);
      expect(w.view()).toMatchObject({ screen: 'G13', key: { state: 'idle', problem } });
      expect(w.card()).toEqual(tourCard({ hint: PROMPT.skip }));
      expect(w.hellos.at(-1)).toEqual(TOUR_HELLO);
      await flush();
      expect(w.store.get('fidget.key')).toBe('');
      expect(w.ctl.keyed()).toBe(false);
      // at the field again, what was wrong is no longer said; and another key can be tried
      w.tour.typing();
      expect(w.view()).toMatchObject({ key: { state: 'idle', problem: 'none' } });
      w.refuses = undefined;
      w.tour.key(KEY);
      w.clock.advance(50);
      expect(w.lines()).toEqual(CORNER.keyIn);
    });
  }

  it('a key that nothing answers in twelve seconds counts as not answered, and the step can still be passed', async () => {
    const w = await past12({ key: true, refuses: 'silent' });
    w.tour.key(KEY);
    w.clock.advance(KEY_CHECK_MS - 100);
    expect(w.view()).toMatchObject({ key: { state: 'checking' } });
    w.clock.advance(100);
    expect(w.lines()).toEqual(CORNER.keyDown);
    expect(w.view()).toMatchObject({ key: { state: 'idle', problem: 'down' } });
    expect(w.hellos.at(-1)).toEqual(TOUR_HELLO);
    w.tap();
    expect(w.step()).toBe('G14');
  });

  it('with the link down no key is tried: he says Chesly is not answering', async () => {
    const w = await past12({ key: true });
    const before = w.hellos.length;
    w.ctl.link(false);
    w.tour.key(KEY);
    expect(w.hellos.length).toBe(before);
    expect(w.lines()).toEqual(CORNER.keyDown);
    expect(w.view()).toMatchObject({ key: { state: 'idle', problem: 'down' } });
  });

  it('a message from his own inbox that comes during the bye reaches the lens once the tour is over', async () => {
    const w = await past12({ key: true });
    w.tour.key(KEY);
    w.clock.advance(50 + KEY_IN_MS);
    expect(w.step()).toBe('G14');
    const anna: Person = { name: 'Anna', network: 'whatsapp', chat: 'c_anna', others: 0 };
    w.deliver({ t: 'incoming', person: anna, message: { from: 'Anna', mine: false, at: '2026-11-25T10:01:00Z', text: 'Are you coming?' }, gist: null });
    expect(w.card().k).not.toBe('incoming');
    w.clock.advance(4500);
    expect(w.step()).toBe('off');
    expect(w.passed).toContain('incoming');
    expect(w.card()).toMatchObject({ k: 'incoming', person: anna });
  });

  it('the network failing in G12 leads straight to the bye: a key could not be tried', async () => {
    const w = await at('G12', { key: true });
    w.deliver({ t: 'error', kind: 'off' });
    w.clock.advance(AWAY_MS);
    expect(w.step()).toBe('G14');
  });

  it('shown again from Settings with no key kept, it is offered again; fidget.tour stays as it was', async () => {
    const w = world({ key: true, stored: { 'fidget.tour': 'done' } });
    await w.boot();
    w.tour.again();
    expect(w.step()).toBe('G2');
  });

  it('his lines fit the corner box as it is: by the lens\'s own measure none is wider than the widest line it already held (217 px)', () => {
    const mine = [CORNER.key, CORNER.keyHow, CORNER.keyIn, CORNER.keyNo, CORNER.keyDown].flat();
    const others = Object.entries(CORNER).filter(([name]) => !name.startsWith('key')).flatMap(([, v]) => (Array.isArray(v) ? [v] : Object.values(v))).flat() as string[];
    const widest = Math.max(...others.map((l) => pretextMeasure.width(l)));
    expect(widest).toBe(217);
    expect(Math.max(...mine.map((l) => pretextMeasure.width(l)))).toBeLessThanOrEqual(widest);
  });
});

