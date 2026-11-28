// Fidget plays one motion at a time in the tour's yard. In G6 and G8b he reads while the draft is typed, and once it is
// whole he hops over to point at its hint: from his first hop on, every frame he stands in is the hop or the point, and he
// never stands at home again until something takes him home. Two motions playing at once had him jump between home and
// the point spot, frame by frame.
import { describe, expect, it } from 'vitest';
import type { Person } from '@fidget/shared';
import { createTour, type TourLook } from '../src/tour';
import type { Card, Input } from '../src/types';
import { SPOT, TOUR_FRAMES, type YardFrame } from '../src/yard';
import { fakeClock } from './fake-clock';

const mia: Person = { name: 'Mia', network: 'telegram', chat: 's_mia', others: 0 };
const draft = (state: 'writing' | 'waiting'): Card => ({ k: 'draft', id: 'd1', person: mia, text: "I'm ten minutes late.", state });

/** The tour alone, with a lens whose card and wholeness the test sets. */
function lensOnly() {
  const clock = fakeClock(0);
  const looks: (TourLook | null)[] = [];
  const w = {
    clock,
    looks,
    card: { k: 'dark' } as Card,
    settled: true,
    tour: null as unknown as ReturnType<typeof createTour>,
    /** A card the controller puts up: the lens holds it, and the tour sees it. */
    show(c: Card) {
      w.card = c;
      w.tour.seen(c);
    },
    yards: (from: number) => looks.slice(from).map((l) => l?.yard ?? null),
  };
  w.tour = createTour({
    clock,
    store: { get: async () => '', set: async () => undefined },
    keeps: true,
    look: (l) => looks.push(l),
    splash: () => Promise.resolve(),
    put: (c) => void (w.card = c),
    card: () => w.card,
    settled: () => w.settled,
    input: (_i: Input) => undefined,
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
    phone: () => undefined,
    lensCard: () => undefined,
  });
  return w;
}

/** From a first open, on the phone's buttons, to G5's prompt. */
async function toG5() {
  const w = lensOnly();
  await w.tour.start('stored');
  for (let i = 0; i < 8; i++) w.tour.act();
  w.clock.advance(300 + 6000);
  expect(w.tour.step()).toBe('G3');
  w.tour.act();
  w.clock.advance(3000);
  expect(w.tour.step()).toBe('G5');
  return w;
}

/** The draft comes, is typed for `typing` ms (he reads), and is whole: he hops over and points. */
function draftComes(w: ReturnType<typeof lensOnly>, typing: number): number {
  w.settled = false;
  w.show(draft('writing'));
  const from = w.looks.length;
  w.clock.advance(typing);
  w.card = draft('waiting');
  w.settled = true;
  w.clock.advance(4000);
  return from;
}

/** The frames from his first hop on: none at home, and each one the hop or the point, in their order. */
function oneMotion(frames: (YardFrame | null)[]): void {
  const first = frames.findIndex((f) => f !== null && f.who === 'bound');
  expect(first).toBeGreaterThanOrEqual(0);
  const after = frames.slice(first);
  expect(after.filter((f) => f === null || (f.x === SPOT.home && f.who !== 'bound'))).toEqual([]);
  expect(after.every((f) => f !== null && (f.who === 'bound' || f.who === 'point'))).toBe(true);
  const xs = after.map((f) => f?.x ?? 0);
  expect(xs.every((x, i) => i === 0 || x <= xs[i - 1])).toBe(true);
  expect(after.at(-1)).toEqual(TOUR_FRAMES.pointDraft[0]);
}

describe('Fidget plays one motion at a time', () => {
  for (const typing of [0, 400, 1100, 1700, 1900]) {
    it(`G6: once the draft is whole (${typing} ms of typing) he hops over and points, and never stands at home again on the way`, async () => {
      const w = await toG5();
      const from = draftComes(w, typing);
      expect(w.tour.step()).toBe('G6');
      const frames = w.yards(from);
      expect(frames[0]).toEqual(TOUR_FRAMES.read[0]);
      oneMotion(frames);
    });
  }

  it('G8b: the same, after Mia\'s reply and his answer to it', async () => {
    const w = await toG5();
    draftComes(w, 600);
    w.show({ k: 'sent', person: mia, text: "I'm ten minutes late.", at: '2026-11-25T10:00:00Z', sample: true, count: 1 });
    expect(w.tour.step()).toBe('G7');
    w.clock.advance(5000);
    w.show({ k: 'incoming', person: mia, message: { from: 'Mia', mine: false, at: '2026-11-25T10:00:00Z', text: 'Okay, see you soon!' }, gist: null });
    expect(w.tour.step()).toBe('G8');
    const from = draftComes(w, 1100);
    expect(w.tour.step()).toBe('G8b');
    oneMotion(w.yards(from));
  });

  it('G6 still reads while the draft is typed, three passes, when it takes long to be whole', async () => {
    const w = await toG5();
    w.settled = false;
    w.show(draft('writing'));
    const from = w.looks.length;
    w.clock.advance(3000);
    const frames = w.yards(from);
    expect(frames.every((f) => f !== null && f.who === 'read' && f.x === SPOT.home)).toBe(true);
    expect(frames.at(-1)).toEqual(TOUR_FRAMES.read[0]);
  });
});
