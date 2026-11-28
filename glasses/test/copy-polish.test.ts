// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ClientMessage, Person, Pledge } from '@fidget/shared';
import { createClock } from '../src/clock';
import { createController } from '../src/controller';
import { createLane } from '../src/lane';
import { mountPhone, type PhoneState, type PhoneStatus } from '../src/phone';
import { createRenderer, pretextMeasure, wordsShown } from '../src/renderer';
import { DARK, motionFor, screenFor } from '../src/screens';
import { createStage } from '../src/stage';
import { AWAKE_MS, createTour, sayBoxes, SENT_ON_MS, type TourLook } from '../src/tour';
import { CHROME, CORNER, HOLD_LINE, P4_QUIET, PHONE, PROMPT, STAGE } from '../src/tour-copy';
import type { Art, Card, Page, TrailEntry } from '../src/types';
import { TOUR_FRAMES } from '../src/yard';
import { fakeClock } from './fake-clock';

// What a person reads on the lens or the phone never names Claude or its maker, never says AI, has no em dash and never says "the first".
const BANNED = /claude|anthropic|\bA\.?I\b|\u2014|\bthe first\b/i;

const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };

describe('the phone page, in every state', () => {
  afterEach(() => vi.useRealTimers());

  const base: PhoneState = { status: 'listening', mode: 'sample', listen: 'always', voices: 'all', record: false, keyProblem: 'none', people: [], everyone: false, trail: [], scripted: false, pledges: [] };
  const STATUSES: PhoneStatus[] = ['starting', 'listening', 'hold', 'offrecord', 'offline', 'notsetup', 'paused', 'nomic', 'nohear'];
  const PEOPLE: PhoneState['people'] = [
    { chat: 's_mia', name: 'Mia Korhonen', network: 'telegram', picked: true },
    { chat: 's_sophia', name: 'Sophia Lind', network: 'telegram', picked: false },
    { chat: 's_sofia', name: 'Sofia Marin', network: 'telegram', picked: false },
    { chat: 's_leo', name: 'Leo Salminen', network: 'discord', picked: false },
  ];
  const TRAIL: TrailEntry[] = [
    { at: '2026-11-25T16:42:00.000Z', said: "What's new with Anna?", who: 'Anna Virtanen', net: 'telegram', text: 'She is in for six.', kind: 'answer' },
    { at: '2026-11-25T16:30:00.000Z', said: '', who: 'Mia Korhonen', net: 'telegram', text: 'Mia: I got us the table by the window.', kind: 'incoming' },
    { at: '2026-11-25T16:12:00.000Z', said: "Tell Mia I'm ten minutes late.", who: 'Mia Korhonen', net: 'telegram', text: "Sent to Mia: I'm ten minutes late.", kind: 'sent' },
    { at: '2026-11-25T15:05:00.000Z', said: 'Tell Leo the game is off.', who: 'Leo Salminen', net: 'discord', text: 'Not sent to Leo: The game is off.', kind: 'dropped' },
  ];
  const LEO = { name: 'Leo Salminen', network: 'discord', chat: 's_leo', others: 0 };
  const pledge = (id: string, text: string, rest: Partial<Pledge> = {}): Pledge => ({ id, text, mine: true, name: null, person: null, due: null, at: '2026-11-25T08:00:00+02:00', from: 'talk', ...rest });
  const PLEDGES: Pledge[] = [
    pledge('p1', 'Send Leo the deck by Friday.', { name: 'Leo', person: LEO, due: '2026-11-27T09:00:00+02:00' }),
    pledge('p2', 'Leo pays you back tomorrow.', { mine: false, name: 'Leo', due: '2026-11-26T09:00:00+02:00' }),
    ...Array.from({ length: 5 }, (_, i) => pledge(`x${i}`, `Thing ${i}.`)),
  ];

  /** Every word in the page as it stands: hidden parts too, and the names and hints that only a screen reader or an empty field shows. */
  function words(root: HTMLElement): string {
    const attrs = [...root.querySelectorAll('*')].flatMap((el) => ['aria-label', 'placeholder', 'title', 'alt'].map((a) => el.getAttribute(a) ?? ''));
    return [root.textContent ?? '', ...attrs].join('\n');
  }

  it('never names Claude, never says AI, has no em dash and never says "the first", the line on the time, the weather and the place included', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="app"></div>';
    const root = document.getElementById('app') as HTMLElement;
    const actions = { say: vi.fn(), setKey: vi.fn(), setListen: vi.fn(), setVoices: vi.fn(), setRecord: vi.fn(), setPicked: vi.fn(), clearTrail: vi.fn(), again: vi.fn(), donePledge: vi.fn() };
    const page = mountPhone(root, actions, art, 'Europe/Helsinki', () => new Date('2026-11-25T12:00:00+02:00'));
    const seen: string[] = [words(root)];
    const look = (s: PhoneState) => {
      page.update(s);
      seen.push(words(root));
    };
    for (const status of STATUSES)
      for (const keyProblem of ['none', 'refused', 'plan'] as const)
        for (const mode of ['sample', 'account'] as const) look({ ...base, status, keyProblem, mode });
    for (const listen of ['always', 'hold'] as const)
      for (const voices of ['all', 'mine'] as const)
        for (const record of [false, true]) look({ ...base, listen, voices, record, scripted: record });
    look({ ...base, people: PEOPLE, everyone: false, trail: TRAIL, pledges: PLEDGES });
    look({ ...base, people: PEOPLE, everyone: true, trail: TRAIL, pledges: PLEDGES });
    // the folds open, a key that does not look right, and a conversation playing
    for (const b of root.querySelectorAll<HTMLButtonElement>('button')) if (b.textContent?.startsWith('Show all')) b.click();
    seen.push(words(root));
    const key = root.querySelector<HTMLInputElement>('input[type="password"]') as HTMLInputElement;
    key.value = 'not a key';
    [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Use my messages')?.click();
    seen.push(words(root));
    [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Play a conversation')?.click();
    seen.push(words(root));
    vi.advanceTimersByTime(30_000);
    seen.push(words(root));

    const all = seen.join('\n');
    // the sweep reached the states whose words show only there
    for (const line of [
      "Words go to a speech service, and to the services that read them and write his answers. Fidget's server keeps no sound and no transcript; the voices he knows are kept as prints, numbers made from their sound, until you forget them under Voices he knows.",
      "For the time, the weather and where you are, he uses your phone's clock, your connection's rough city and MET Norway's forecast, only to answer, and keeps none of it.",
      'Key refused. See Your messages.', 'No API plan yet. See Your messages.', 'Hearing is down for a moment. Type below.',
      "That doesn't look like a Chesly key.", 'Playing…', 'Show fewer', 'Fidget is reading your own messages.', 'A script is playing, so Fidget uses the sample inbox, whatever key is saved.',
    ]) expect(all).toContain(line);
    for (const text of seen) expect(text.match(BANNED)?.[0] ?? null).toBeNull();
  });
});

describe('the lens copy, by the lens\'s own measure', () => {
  const AT = { now: new Date('2026-11-25T15:00:00Z'), zone: 'UTC', listen: 'always' as const, record: false };
  const HINT_CUT = 356;   // the hint's box, 8 px in: it ends short of Fidget's corner at x 376
  const entry: TrailEntry = { at: '2026-11-25T14:05:00Z', said: "Tell Mia I'm ten minutes late.", who: 'Mia Korhonen', net: 'telegram', text: "Sent to Mia: I'm ten minutes late.", kind: 'sent' };

  it("Today's hint says which swipe goes where, the tap first as in the hints of the other cards, and fits its box whole (316 of 356 px)", () => {
    const hint = screenFor({ k: 'today', entry, i: 2, n: 3 }, AT).hint;
    expect(hint).toBe('tap: close  ·  up: older  ·  down: newer');
    expect(pretextMeasure.width(hint)).toBe(316);
    expect(pretextMeasure.width(hint)).toBeLessThanOrEqual(HINT_CUT);
    // a card that is leaving says tap: keep it, and nothing of an empty trail changes
    expect(screenFor({ k: 'today', entry, i: 2, n: 3, leaving: true }, AT).hint).toBe('tap: keep it');
    expect(screenFor({ k: 'today', entry: null, i: 0, n: 0 }, AT).hint).toBe('tap: close');
  });
});

/** The app's controller on fakes, each card it puts up shown whole at once. */
function lens(stored: Record<string, string> = {}) {
  const clock = fakeClock(0);
  const written: ClientMessage[] = [];
  const phones: PhoneState[] = [];
  const ctl: ReturnType<typeof createController> = createController({
    set: () => ctl.shown(),
    settled: () => true, redraw: () => undefined, restyle: () => undefined, hold: () => undefined,
    session: { send: (m) => (written.push(m), true), reconnect: () => undefined },
    hear: () => undefined, store: { get: async (k) => stored[k] ?? '', set: async () => undefined },
    clock, today: () => '2026-11-25', zone: 'UTC', exit: () => undefined, phone: (s) => void phones.push(s), scripted: false,
  });
  const boot = async () => {
    await ctl.start();
    ctl.link(true);
    ctl.event({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' });
    clock.advance(1500);
  };
  return { clock, written, phones, ctl, boot };
}

const MIA: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 };
const LENS_AT = { now: new Date('2026-11-25T15:00:00Z'), zone: 'UTC', listen: 'always' as const, record: false };

describe('the offline card', () => {
  it('ends on a line that stays true when the same outage dropped a waiting draft (200 px by the lens\'s measure)', async () => {
    const l = lens();
    await l.boot();
    l.ctl.event({ t: 'catch', kind: 'tell' });
    l.ctl.event({ t: 'heard', text: "Tell Mia I'm ten minutes late.", final: true });
    l.ctl.event({ t: 'person', person: MIA });
    l.ctl.event({ t: 'draft', id: 'd1', person: MIA, text: "I'm ten minutes late." });
    expect(l.ctl.card()).toMatchObject({ k: 'draft', state: 'waiting' });
    l.ctl.link(false);
    expect(screenFor(l.ctl.card(), LENS_AT).under.text).toBe('Gone. Nothing was sent.');
    l.clock.advance(10_000);
    const offline = l.ctl.card();
    expect(offline).toEqual({ k: 'error', kind: 'offline' });
    const s = screenFor(offline, LENS_AT);
    expect([s.title.text, s.words.text, s.under.text]).toEqual(['No connection', 'Waiting for the network.', 'It comes back by itself.']);
    expect(pretextMeasure.width(s.under.text)).toBe(200);
    expect(l.written.filter((m) => m.t === 'send')).toEqual([]);
  });
});

/** The tour on a fake host: the cards the controller would put up are told to it by hand, and every look it lays over the lens is kept. */
function tourOn() {
  const clock = fakeClock(0);
  let card: Card = { k: 'dark' };
  const looks: (TourLook | null)[] = [];
  const tour = createTour({
    clock, store: { get: async () => '', set: async () => undefined }, keeps: false,
    look: (l) => looks.push(l), splash: () => Promise.resolve(),
    put: (c) => void (card = c), card: () => card, settled: () => true,
    input: () => undefined, say: () => true, pass: () => undefined, drop: () => undefined, keep: () => undefined, online: () => true,
    touring: () => undefined, reschedule: () => undefined, listen: () => 'always', voices: () => 'all',
    setListen: () => undefined, setVoices: () => undefined, phone: () => undefined, lensCard: () => undefined,
  });
  const seen = (c: Card) => {
    card = c;
    tour.seen(c);
  };
  return { clock, tour, seen, box: () => looks.at(-1)?.box?.lines ?? null };
}

describe('the tour\'s speech box on sending', () => {
  const draft = (id: string, state: 'writing' | 'waiting' | 'window' | 'stopped'): Card => ({ k: 'draft', id, person: MIA, text: "I'm ten minutes late.", state });
  const sent: Card = { k: 'sent', person: MIA, text: "I'm ten minutes late.", at: '2026-11-25T15:00:00Z', sample: true, count: 0 };

  /** The tour from its start to G8b, the second draft waiting under his box and him pointing at its hint, as the controller would put the cards up. */
  function toG8b(): ReturnType<typeof tourOn> {
    const t = tourOn();
    t.tour.again();
    t.clock.advance(6000);
    t.tour.input({ t: 'tap' });
    t.clock.advance(AWAKE_MS);
    t.seen(draft('d1', 'writing'));
    t.seen(draft('d1', 'waiting'));
    t.clock.advance(400);
    t.seen(draft('d1', 'window'));
    t.seen(sent);
    t.seen({ k: 'incoming', person: MIA, message: { from: 'Mia Korhonen', mine: false, at: '2026-11-25T15:00:05Z', text: 'Okay, see you soon!' }, gist: null });
    t.seen(draft('d2', 'writing'));
    t.seen(draft('d2', 'waiting'));
    t.clock.advance(5000);
    return t;
  }

  it('G8b, after a swipe stops the send: no box over Stopped, his box asks again once the draft waits, and goes again with the next two seconds', () => {
    const t = toG8b();
    expect([t.tour.step(), t.box()]).toEqual(['G8b', CORNER.same]);
    t.seen(draft('d2', 'window'));
    expect(t.box()).toBeNull();
    // the controller's stopped draft, which takes neither a tap nor words to send, then the same draft waiting again
    t.seen(draft('d2', 'stopped'));
    expect(t.box()).toBeNull();
    t.clock.advance(1500);
    t.seen(draft('d2', 'waiting'));
    expect([t.tour.step(), t.box()]).toEqual(['G8b', CORNER.same]);
    t.clock.advance(30_000);
    expect([t.tour.step(), t.box()]).toEqual(['G8b', CORNER.same]);
    t.seen(draft('d2', 'window'));
    expect(t.box()).toBeNull();
    t.seen(sent);
    t.clock.advance(SENT_ON_MS);
    expect([t.tour.step(), t.box()]).toEqual(['G9', CORNER.ask]);
  });

  it('G8b takes its box down when the two seconds start, over Sending and over Sent; G6 keeps its own line, and G9 brings the next', () => {
    const t = tourOn();
    t.tour.again();
    t.clock.advance(6000);
    t.tour.input({ t: 'tap' });
    t.clock.advance(AWAKE_MS);
    expect(t.tour.step()).toBe('G5');
    t.seen(draft('d1', 'writing'));
    t.seen(draft('d1', 'waiting'));
    t.clock.advance(400);
    expect([t.tour.step(), t.box()]).toEqual(['G6', CORNER.promise]);
    t.seen(draft('d1', 'window'));
    expect(t.box()).toEqual(CORNER.promise);
    t.seen(sent);
    expect(t.tour.step()).toBe('G7');
    t.seen({ k: 'incoming', person: MIA, message: { from: 'Mia Korhonen', mine: false, at: '2026-11-25T15:00:05Z', text: 'Okay, see you soon!' }, gist: null });
    t.seen(draft('d2', 'writing'));
    t.seen(draft('d2', 'waiting'));
    t.clock.advance(400);
    expect([t.tour.step(), t.box()]).toEqual(['G8b', CORNER.same]);
    t.seen(draft('d2', 'window'));
    expect(t.box()).toBeNull();
    t.seen(sent);
    t.clock.advance(SENT_ON_MS - 1);
    expect([t.tour.step(), t.box()]).toEqual(['G8b', null]);
    t.clock.advance(1);
    expect([t.tour.step(), t.box()]).toEqual(['G9', CORNER.ask]);
  });
});

describe('a dark lens and a burst of cards', () => {
  const mia = MIA;
  const asked = { from: 'Mia Korhonen', mine: false, at: '2026-11-25T14:48:00Z', text: 'Are you on your way?' };
  const reply = { chat: 's_mia', message: asked };
  const said = 'Stuck in traffic, twenty minutes at least.';
  // "Reply to Mia.": the cards the server's frames bring within a few ms, each frame in its own task
  const BURST: Card[] = [
    { k: 'catch', kind: 'tell', heard: 'Reply to Mia.', person: mia, step: null },
    { k: 'catch', kind: 'tell', heard: 'Reply to Mia.', person: mia, step: 'writing', reply },
    { k: 'draft', id: null, person: mia, text: 'Stuck in', state: 'writing', answers: asked, suggested: true },
    { k: 'draft', id: 'd1', person: mia, text: said, state: 'waiting', answers: asked, suggested: true },
  ];
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  /** A renderer on a fake clock, every write noted with the time it went out; a write can be held out until it is let go. */
  function rig() {
    const clock = fakeClock(0);
    const calls: string[] = [];
    let gate: Promise<void> | null = null;
    let open: () => void = () => undefined;
    const wait = async () => {
      if (gate) await gate;
    };
    const writer = {
      page: async (_p: Page) => {
        calls.push(`${clock.now()} page`);
        await wait();
      },
      text: async (_id: number, name: string) => {
        calls.push(`${clock.now()} ${name}`);
        await wait();
      },
      picture: async (_id: number, name: string) => {
        calls.push(`${clock.now()} ${name}`);
        await wait();
      },
    };
    const renderer = createRenderer(writer, art, pretextMeasure, { clock });
    const hold = () => void (gate = new Promise<void>((resolve) => (open = resolve)));
    const release = () => {
      gate = null;
      open();
    };
    return { clock, calls, renderer, hold, release };
  }

  it('waits 25 ms, then goes on with a page of the last card first: no title of the first goes out alone before it', async () => {
    const r = rig();
    await r.renderer.show(DARK);
    r.calls.length = 0;
    for (const [i, card] of BURST.entries()) {
      void r.renderer.show(screenFor(card, LENS_AT));
      await settle();
      if (i < BURST.length - 1) r.clock.advance(5);
    }
    expect(r.calls).toEqual([]);
    r.clock.advance(9);
    expect(r.calls).toEqual([]);
    r.clock.advance(1);
    await settle();
    expect(r.calls[0]).toBe('25 page');
    expect(r.calls.filter((c) => c.endsWith('page'))).toHaveLength(1);
  });

  it('a lone card from dark goes 25 ms after it came', async () => {
    const r = rig();
    await r.renderer.show(DARK);
    r.calls.length = 0;
    void r.renderer.show(screenFor({ k: 'whisper', asked: 'How far away is the moon?', text: 'About 384,000 km.', state: 'whole' }, LENS_AT));
    await settle();
    r.clock.advance(24);
    await settle();
    expect(r.calls).toEqual([]);
    r.clock.advance(1);
    await settle();
    expect(r.calls.slice(0, 3)).toEqual(['25 title', '25 words', '25 under']);
  });

  it('a lit lens takes a change at once, and so does a dark one while a write is still on its way there', async () => {
    const lit = rig();
    await lit.renderer.show(screenFor(BURST[0], LENS_AT));
    lit.calls.length = 0;
    void lit.renderer.show(screenFor(BURST[1], LENS_AT));
    await settle();
    expect(lit.calls[0]).toBe('0 page');

    const flying = rig();
    await flying.renderer.show(screenFor(BURST[3], LENS_AT));
    flying.hold();
    void flying.renderer.show(DARK);
    await settle();
    expect(flying.calls.at(-1)).toBe('0 page');
    flying.calls.length = 0;
    void flying.renderer.show(screenFor(BURST[0], LENS_AT));
    flying.release();
    await settle();
    expect(flying.calls[0]).toBe('0 title');
  });

  it('through the stage, on a lane that takes 165 ms a page and 80 ms a text, as the lane log had it (cards at 0, 4, 5 and 61 ms): the page goes first at 25 ms and lands at 190 ms', async () => {
    const clock = fakeClock(0);
    const writes: string[] = [];
    const wait = (ms: number) => new Promise<void>((resolve) => clock.after(ms, resolve));
    const lane = {
      page: async () => {
        const t = clock.now();
        await wait(165);
        writes.push(`${t}-${clock.now()} page`);
      },
      text: async (_id: number, name: string) => {
        const t = clock.now();
        await wait(80);
        writes.push(`${t}-${clock.now()} ${name}`);
      },
      picture: async (_id: number, name: string) => {
        const t = clock.now();
        await wait(112);
        writes.push(`${t}-${clock.now()} ${name}`);
      },
    };
    let stage: ReturnType<typeof createStage> | null = null;
    const renderer = createRenderer(lane, art, pretextMeasure, { clock, freeze: (on) => stage?.freeze(on), landed: () => stage?.landed() });
    stage = createStage({
      show: (s) => void renderer.show(s), clock, screen: (card) => screenFor(card, LENS_AT), motion: motionFor, frames: () => 2,
      visible: (full) => wordsShown(pretextMeasure, full), caughtUp: renderer.caughtUp,
    });
    const run = async (ms: number) => {
      for (let t = 0; t < ms; t++) {
        clock.advance(1);
        await settle();
      }
    };
    stage.set({ k: 'dark' });
    await run(600);
    writes.length = 0;
    const from = clock.now();
    for (const [ms, card] of [[0, BURST[0]], [4, BURST[1]], [1, BURST[2]], [56, BURST[3]]] as const) {
      await run(ms);
      stage.set(card);
      await settle();
    }
    await run(400);
    const first = writes[0].split(' ');
    expect(first[1]).toBe('page');
    expect(first[0]).toBe(`${from + 25}-${from + 190}`);
  });
});

describe("a dark lens's wait, on the app's clock", () => {
  afterEach(() => vi.useRealTimers());
  const flush = async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };
  const incoming: Card = { k: 'incoming', person: MIA, message: { from: 'Mia Korhonen', mine: false, at: '2026-11-25T14:58:00Z', text: 'Are you on your way?' }, gist: null };
  const whisper: Card = { k: 'whisper', asked: 'How far away is the moon?', text: 'About 384,000 km.', state: 'whole' };

  /**
   * The lens as app.ts puts it together: the app's own clock, the stage, and a renderer given that clock. The dark page
   * lands while the page's timers run; from then on they stall, as in a hidden or throttled page. Time still moves, and
   * what comes from the glasses or the server pokes the clock (`poke`), as app.ts does.
   */
  async function stalledLens() {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-11-25T15:00:00Z'));
    const clock = createClock();
    const writes: string[] = [];
    const writer = {
      page: async (_p: Page) => void writes.push('page'),
      text: async (_id: number, name: string) => void writes.push(name),
      picture: async (_id: number, name: string) => void writes.push(name),
    };
    let stage: ReturnType<typeof createStage> | null = null;
    const renderer = createRenderer(writer, art, pretextMeasure, { clock, freeze: (on) => stage?.freeze(on), landed: () => stage?.landed() });
    stage = createStage({
      show: (s) => void renderer.show(s), clock, screen: (card) => screenFor(card, LENS_AT), motion: motionFor, frames: () => 2,
      visible: (full) => wordsShown(pretextMeasure, full), caughtUp: renderer.caughtUp,
    });
    stage.set({ k: 'dark' });
    await vi.advanceTimersByTimeAsync(2000);
    expect([writes, renderer.caughtUp()]).toEqual([['page'], true]);
    writes.length = 0;
    const poke = async (ms: number) => {
      vi.setSystemTime(Date.now() + ms);
      clock.poke();
      await flush();
    };
    return { stage, renderer, writes, poke, clock };
  }

  it('lights up for a whisper or a new message at the first poke 25 ms on, with the timers stalled', async () => {
    for (const [card, first] of [[whisper, 'title'], [incoming, 'page']] as const) {
      const l = await stalledLens();
      await l.poke(0);
      l.stage.set(card);
      await flush();
      await l.poke(10);
      expect(l.writes).toEqual([]);
      await l.poke(20);
      expect(l.writes[0]).toBe(first);
      vi.useRealTimers();
    }
  });

  it("answers a finger held on a dark lens at the first poke 25 ms on, with the timers stalled: the meter's dots", async () => {
    const l = await stalledLens();
    await l.poke(0);
    l.stage.hold(true);
    l.renderer.hold(true);
    l.renderer.meter('11111');
    await flush();
    expect(l.writes).toEqual([]);
    await l.poke(30);
    expect(l.writes[0]).toBe('meter');
  });

  it("counts the wait in the lane's log: a card on a dark lens fell due when it came, 25 ms before its first write", async () => {
    for (const [card, first] of [[whisper, 'text title'], [incoming, 'page page']] as const) {
      const clock = fakeClock(0);
      const lines: string[] = [];
      const nothing = { page: async () => undefined, text: async () => undefined, picture: async () => undefined };
      const lane = createLane(nothing, clock, (line) => lines.push(line));
      const renderer = createRenderer(lane, art, pretextMeasure, { notes: lane, clock });
      const run = async (ms: number) => {
        for (let t = 0; t < ms; t++) {
          clock.advance(1);
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      };
      void renderer.show(DARK);
      await run(400);
      expect(lines.filter((l) => l.includes(' page page '))).toHaveLength(1);
      lines.length = 0;
      void renderer.show(screenFor(card, LENS_AT));
      await run(400);
      expect(lines[0]).toMatch(new RegExp(`^fidget:lane \\d+ ${first} \\d+B wait 25ms `, 'u'));
    }
  });
});

describe("Today on the lens, for a line that may be a friend's", () => {
  const entry = (over: Partial<TrailEntry>): TrailEntry => ({ at: '2026-11-25T14:05:00Z', said: '', who: null, net: null, text: '', kind: 'answer', ...over });
  const ASKED = 'How many hearts does an octopus have?';
  const whisper = entry({ said: ASKED, text: 'Three, and blue blood.', kind: 'whisper' });
  const promise = entry({ said: "I'll pay you back tomorrow.", who: 'Leo Salminen', net: 'discord', text: 'Leo pays you back tomorrow.', kind: 'pledge' });

  it("draws what a whisper answered, and a promise caught in the talk, above the card, dim, in no one's bubble", () => {
    for (const e of [whisper, promise]) {
      const s = screenFor({ k: 'today', entry: e, i: 2, n: 3 }, LENS_AT);
      expect([s.words.text, s.words.level, s.words.pace]).toEqual([e.said, 2, 0]);
      expect(s.chat?.cards).toEqual([{ text: e.text, mine: false, level: 4, border: 15, lines: 3, keep: 2 }]);
      expect(s.chat?.source).toBe(0);
      expect(s.hint).toBe('tap: close  ·  up: older  ·  down: newer');
    }
    // and dims with the card when its time is nearly over
    const leaving = screenFor({ k: 'today', entry: whisper, i: 1, n: 1, leaving: true }, LENS_AT);
    expect([leaving.words.level, leaving.chat?.cards.map((c) => c.level)]).toEqual([1, [3]]);
  });

  it("keeps the wearer's own line on the right where it is surely his: what he asked, sent, dropped or could not find", () => {
    for (const kind of ['answer', 'sent', 'dropped', 'notfound'] as const) {
      const s = screenFor({ k: 'today', entry: entry({ said: 'What did Sophia say about the venue?', text: 'They loved the hall.', kind }), i: 1, n: 1 }, LENS_AT);
      expect([kind, s.words.text, s.chat?.cards.map((c) => c.mine)]).toEqual([kind, '', [true, false]]);
    }
    // a promise or a whisper with nothing said shows its card alone, as a new message does
    const bare = screenFor({ k: 'today', entry: { ...promise, said: '' }, i: 1, n: 1 }, LENS_AT);
    expect([bare.words.text, bare.chat?.cards.map((c) => c.mine)]).toEqual(['', [false]]);
  });

  it('lays the line above the card on the lens, two rows at most, with the card, its time and the hint clear of each other', async () => {
    const pages: Page[] = [];
    const writer = { page: async (p: Page) => void pages.push(p), text: async () => undefined, picture: async () => undefined };
    const long = entry({ said: 'My nephew keeps asking me science questions I cannot answer, like how many hearts an octopus really has?', text: 'Three. Two pump blood through the gills and one through the rest of the body, and its blood is blue.', kind: 'whisper' });
    await createRenderer(writer, art, pretextMeasure).show(screenFor({ k: 'today', entry: long, i: 1, n: 1 }, LENS_AT));
    const boxes = pages[0].texts;
    const byName = (name: string) => boxes.find((b) => b.name === name)!;
    const words = byName('words');
    expect([words.y, words.level]).toEqual([44, 2]);
    expect(words.text.split('\n')).toHaveLength(2);
    const card = byName('card1');
    expect(card.y).toBe(words.y + words.h + 6);
    expect(card.y + card.h).toBeLessThanOrEqual(212);
    expect(byName('time').y + 27).toBeLessThanOrEqual(byName('hint').y);
  });

  it('a whisper the wearer heard is kept in the trail as one, so Today draws its question that way', async () => {
    const l = lens();
    await l.boot();
    l.ctl.event({ t: 'whisper', asked: ASKED });
    l.ctl.event({ t: 'words', text: 'Three.' });
    l.ctl.event({ t: 'answer', text: 'Three.', person: null, source: null, quiet: true });
    expect(l.phones.at(-1)?.trail.map((e) => [e.kind, e.said, e.text])).toEqual([['whisper', ASKED, 'Three.']]);
    l.clock.advance(20_000);
    expect(l.ctl.card().k).toBe('dark');
    l.ctl.input({ t: 'tap' });
    l.ctl.input({ t: 'up' });
    const today = l.ctl.card();
    expect(today).toMatchObject({ k: 'today', i: 1, n: 1 });
    const s = screenFor(today, LENS_AT);
    expect([s.words.text, s.chat?.cards.map((c) => [c.text, c.mine])]).toEqual([ASKED, [['Three.', false]]]);
  });

  it("reads a whisper back from the day's trail kept on the phone", async () => {
    const l = lens({ 'fidget.trail': '2026-11-25', 'fidget.trail.2026-11-25': JSON.stringify([whisper]) });
    await l.boot();
    expect(l.phones.at(-1)?.trail).toEqual([whisper]);
  });
});

describe("the tour's corner box and the lines under a draft, by the lens's own measure", () => {
  const boxes = sayBoxes(pretextMeasure);
  const corner = boxes.corner;
  const yard = { ready: () => new Uint8Array(), png: async () => new Uint8Array() };
  const asked = { from: 'Mia Korhonen', mine: false, at: '2026-11-25T14:48:00Z', text: 'Are you on your way?' };
  const ONE = "I'm ten minutes late.";
  const TWO = "I'm running about ten minutes late, the tram broke down near the station and we are all waiting here.";
  const SAMPLE = 'Sample inbox. No real message was sent.';
  const sentCard = (text: string): Card => ({ k: 'sent', person: MIA, text, at: '2026-11-25T15:00:00Z', sample: true, count: 0, answers: asked });

  /** The page a card makes, in the tour with his box in its corner (G7's line), or outside it. */
  async function page(card: Card, tour: boolean): Promise<Page['texts']> {
    const pages: Page[] = [];
    const writer = { page: async (p: Page) => void pages.push(p), text: async () => undefined, picture: async () => undefined };
    const r = createRenderer(writer, art, pretextMeasure, { yard, boxes });
    if (tour) r.tour({ box: { place: 'corner', lines: CORNER.sent, level: 4 }, yard: TOUR_FRAMES.idle[0] });
    await r.show(screenFor(card, LENS_AT));
    return pages[0].texts;
  }
  const under = (texts: Page['texts']) => {
    const b = texts.find((t) => t.name === 'under')!;
    const rows = b.text.split('\n');
    return { y: b.y + 27 * (rows.length - 1), text: rows.at(-1) ?? '' };
  };

  it('stands at x 321, y 146 to 210, where the line under a two-row draft answering a message would run 45 px under it', () => {
    expect(corner).toEqual({ x: 321, y: 146, w: 247, h: 64 });
    expect(8 + pretextMeasure.width(SAMPLE)).toBe(366);
  });

  it('under a one-row draft, the line stays whole: its ink ends at y 142, above the box', async () => {
    const u = under(await page(sentCard(ONE), true));
    expect(u).toEqual({ y: 120, text: SAMPLE });
    expect(u.y + 22).toBeLessThan(corner.y);
  });

  it('under a two-row draft, the line on the box\'s rows is cut by the renderer\'s own fit, 8 px or more before the box', async () => {
    const texts = await page(sentCard(TWO), true);
    expect(texts.find((t) => t.name === 'words')?.text.split('\n')).toHaveLength(2);
    const u = under(texts);
    expect(u.y).toBe(147);
    expect(u.text).toBe('Sample inbox. No real message…');
    expect(8 + pretextMeasure.width(u.text)).toBeLessThanOrEqual(corner.x - 8);
    // outside the tour, with no box, the same line stays whole
    expect(under(await page(sentCard(TWO), false))).toEqual({ y: 147, text: SAMPLE });
  });

  it('cuts a line kept by its end at its start: what a long whisper answered stays its question', async () => {
    const said = 'About three hundred and eighty four thousand kilometres on average, a little more than one light second, and it drifts away by almost four centimetres a year.';
    const question = 'So my nephew asked me the other day, out of nowhere, how far away is the moon?';
    const texts = await page({ k: 'whisper', asked: question, text: said, state: 'whole' }, true);
    expect(texts.find((t) => t.name === 'words')?.text.split('\n')).toHaveLength(3);
    const u = under(texts);
    expect(u.y + 22).toBeGreaterThan(corner.y);
    expect(u.text.startsWith('└  …')).toBe(true);
    expect(u.text.endsWith('how far away is the moon?')).toBe(true);
    expect(8 + pretextMeasure.width(u.text)).toBeLessThanOrEqual(corner.x - 8);
  });
});

describe("the tour's copy, in Fidget's own voice", () => {
  it('G8b asks for the tap or the words to send in the first person, as the lens box beside it does', () => {
    expect(PHONE.G8b.line).toBe('Tap, or just tell me to send it.');
    expect(CORNER.same.join(' ')).toBe('Tap again, or just tell me to send it.');
  });

  it('never speaks of him as he or him, on the phone or on the lens', () => {
    const lines = [
      ...Object.values(PHONE).flatMap((s) => [s.line, s.quiet ?? '', s.action ?? '', s.second ?? '']),
      ...Object.values(P4_QUIET), ...Object.values(HOLD_LINE), ...Object.values(CHROME), ...Object.values(PROMPT),
      ...Object.values(STAGE).flat(), ...Object.values(CORNER).flatMap((v) => ('always' in v ? [...v.always, ...v.hold] : [...v])),
    ];
    expect(lines.length).toBeGreaterThan(60);
    expect(lines.filter((l) => /\b(he|him|his)\b/i.test(l))).toEqual([]);
  });
});

describe('a waiting draft with another chat on offer', () => {
  it('keeps the voice cue in its hint, says down drops it since up goes to the other chat, and fits the hint\'s box whole (319 of 356 px)', async () => {
    const mias: Person = { ...MIA, others: 1 };
    const draft: Card = { k: 'draft', id: 'd1', person: mias, text: "I'm ten minutes late.", state: 'waiting' };
    const s = screenFor(draft, LENS_AT);
    expect([s.under.text, s.hint]).toEqual(['Not sent yet. Swipe up for another chat.', 'tap or tell me to send  ·  down: drop it']);
    expect(pretextMeasure.width(s.hint)).toBe(319);
    const pages: Page[] = [];
    await createRenderer({ page: async (p: Page) => void pages.push(p), text: async () => undefined, picture: async () => undefined }, art, pretextMeasure).show(s);
    expect(pages[0].texts.find((t) => t.name === 'hint')?.text).toBe(s.hint);
    // a suggestion with another chat on offer says so, with the same hint
    expect(screenFor({ ...draft, suggested: true }, LENS_AT).hint).toBe(s.hint);
  });
});
