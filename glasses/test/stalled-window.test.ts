// The phone in the background: the page's timers stall (a hidden or throttled page) while the two seconds of "Sending. Swipe to
// stop." run, and the page catches up on whatever arrives from the glasses. A stop made while the lens still offers it stops the
// send, and a window that ends far too late is never sent. Fakes only: the app's controller and link on a clock whose timers run
// only when it is poked, as a stalled page's do. No network.
import { describe, expect, it } from 'vitest';
import type { Input } from '../src/types';
import { dueList, type Clock } from '../src/clock';
import { WINDOW_MS } from '../src/controller';
import { catchUp } from '../src/stall';
import { MIA, READY, appOn } from './app-link-rig';

/** A page's clock: its time runs on with the world's, and what fell due runs only on a poke, or when its timer fires on time. */
function stallingClock(start: number): Clock & { stall(ms: number): void; poke(): void; advance(ms: number): void } {
  const due = dueList();
  let now = start;
  const poke = () => { for (let d = due.take(now); d !== undefined; d = due.take(now)) d.fn(); };
  return {
    now: () => now,
    after(ms, fn) {
      const d = due.add(now + Math.max(0, ms), fn);
      return () => due.remove(d);
    },
    stall(ms) { now += ms; },
    poke,
    advance(ms) {
      const until = now + ms;
      for (let d = due.first(); d !== undefined && d.at <= until; d = due.first()) {
        now = Math.max(now, d.at);
        poke();
      }
      now = until;
    },
  };
}

async function windowUp() {
  const a = await appOn(() => {}, stallingClock(Date.parse('2026-11-24T16:00:00Z')));
  const s = a.last();
  s.open();
  s.event(READY);
  s.event({ t: 'catch', kind: 'tell' });
  s.event({ t: 'person', person: MIA });
  s.event({ t: 'draft', id: 'd1', person: MIA, text: "I'm ten minutes late." });
  a.c.shown();
  a.c.input({ t: 'tap' });
  a.c.shown();                                     // the lens shows the window: its two seconds run from here
  expect(a.c.card()).toMatchObject({ k: 'draft', state: 'window' });
  const windowOpen = () => { const c = a.c.card(); return c.k === 'draft' && c.state === 'window'; };
  /** What the page does with an input from the glasses, as glasses/src/app.ts takes it. */
  const arrives = (i: Input) => catchUp(a.clock, windowOpen, () => a.c.input(i));
  return { a, arrives, sends: () => s.messages().filter((m) => m.t === 'send') };
}

describe('the two seconds before a send, on a page whose timers have stalled', () => {
  for (const [name, stop] of [['a swipe down', { t: 'down' }], ['a swipe up', { t: 'up' }], ['the app leaving the front', { t: 'front', on: false }], ['the glasses taken off', { t: 'worn', on: false }]] as [string, Input][]) {
    it(`${name}, made while the lens still says "Swipe to stop.", stops the send however late the page wakes`, async () => {
      const { a, arrives, sends } = await windowUp();
      a.clock.stall(5_000);
      arrives(stop);
      expect(sends()).toHaveLength(0);
      expect(a.c.card()).toMatchObject({ k: 'draft', state: 'stopped' });
    });
  }

  it('a window that ends far too late is not sent: the lens says "Stopped. Not sent."', async () => {
    const { a, arrives, sends } = await windowUp();
    a.clock.stall(5_000);
    arrives({ t: 'tap' });                          // not a stop: the page catches up, and the window's end is long past
    expect(sends()).toHaveLength(0);
    expect(a.lens()).toContain('Stopped. Not sent.');
  });

  it('a window that ends a little late still sends', async () => {
    const { a, sends } = await windowUp();
    a.clock.stall(WINDOW_MS + 500);
    a.clock.poke();
    expect(sends()).toHaveLength(1);
  });

  it('a window whose timer fires on time sends', async () => {
    const { a, sends } = await windowUp();
    a.clock.advance(WINDOW_MS);
    expect(sends()).toHaveLength(1);
  });
});

describe('a page that runs its timers once a second', () => {
  it('still sends: a window that ends a full second late is an ordinary one', async () => {
    const { a, sends } = await windowUp();
    a.clock.stall(WINDOW_MS + 1_000);
    a.clock.poke();
    expect(sends()).toHaveLength(1);
  });

  it('does not send two seconds late', async () => {
    const { a, sends } = await windowUp();
    a.clock.stall(WINDOW_MS + 2_000);
    a.clock.poke();
    expect(sends()).toHaveLength(0);
    expect(a.lens()).toContain('Stopped. Not sent.');
  });
});
