// The lane switch (?lane=1): the simulator answers at once, real glasses do not. Wrapped around the bridge, this makes
// each write take as long as it takes on glasses (a text 80 ms, a picture 112 ms and 0.06 ms a byte, a page 165 ms with
// its blank flash), one at a time, and logs each one, so the pace of every card can be seen and counted before there is
// hardware. A log line never holds a word of any text.

import type { Clock } from './clock';
import type { Level, Page } from './types';

/** What draws on the glasses: the bridge, or the lane around it. `due`: when the write fell due, for the log's wait. */
export interface Writer {
  page(page: Page, due?: number): Promise<void>;
  text(id: number, name: string, text: string, level: Level, due?: number): Promise<void>;
  picture(id: number, name: string, png: Uint8Array, due?: number): Promise<void>;
}

/** What the renderer tells the lane's log besides its writes. */
export interface LaneNotes {
  drop(what: 'fidget' | 'meter' | 'bars'): void;   // a frame that was due and never sent
  heldRedraw(): void;                               // a page written under a held finger: it must never happen
}

export const LANE = { text: 80, picture: 112, byte: 0.06, page: 165, flash: 70 } as const;

const blank = (text: string): boolean => text.trim() === '';
const bytes = (text: string): number => new TextEncoder().encode(text).length;

export function createLane(inner: Writer, clock: Clock, log: (line: string) => void): Writer & LaneNotes {
  let tail: Promise<void> = Promise.resolve();
  let n = 0;
  let first: number | null = null;
  const texts = new Map<number, { text: string; level: Level }>();   // what the glass shows, box by box
  const pictures = new Map<number, Uint8Array>();
  const tally = { text: 0, picture: 0, page: 0, drop: 0, busy: 0, from: null as number | null, to: 0 };

  const until = (at: number) => new Promise<void>((resolve) => {
    if (clock.now() >= at) resolve();
    else clock.after(at - clock.now(), resolve);
  });

  // A write that fails fails for its caller, and the lane goes on with the next.
  function write(kind: 'text' | 'picture' | 'page', box: string, size: number, cost: number, due: number, job: (start: number) => Promise<void>, repeat: () => boolean): Promise<void> {
    const run = tail.then(async () => {
      if (repeat()) {
        log(`fidget:lane repeat ${box}`);
        return;
      }
      const start = clock.now();
      first ??= start;
      tally.from ??= start;
      await job(start);
      const end = Math.max(clock.now(), start + cost);   // the glass's time, or the simulator's own when it was slower
      await until(end);
      tally[kind]++;
      tally.busy += end - start;
      tally.to = end;
      log(`fidget:lane ${++n} ${kind} ${box} ${size}B wait ${Math.max(0, start - due)}ms took ${Math.round(end - start)}ms at ${start - first}ms`);
    });
    tail = run.catch(() => undefined);
    return run;
  }

  function counted(): void {
    log(`fidget:lane tally text ${tally.text} picture ${tally.picture} page ${tally.page} drop ${tally.drop} busy ${Math.round(tally.busy)}ms span ${Math.round(tally.to - (tally.from ?? tally.to))}ms`);
    Object.assign(tally, { text: 0, picture: 0, page: 0, drop: 0, busy: 0, from: null, to: 0 });
  }

  return {
    page(page, due = clock.now()) {
      const done = write('page', 'page', bytes(JSON.stringify(page)), LANE.page, due, async (start) => {
        await inner.page({ ...page, texts: page.texts.map((t) => ({ ...t, text: '' })) });
        await until(start + LANE.flash);
        await inner.page(page);
        texts.clear();
        pictures.clear();
        for (const t of page.texts) texts.set(t.id, { text: t.text, level: t.level });
      }, () => false);
      // A page with nothing on it is the lens going dark: the card that was up is counted.
      return page.texts.every((t) => blank(t.text)) ? done.then(counted) : done;
    },
    text(id, name, text, level, due = clock.now()) {
      return write('text', name, bytes(text), LANE.text, due, async () => {
        await inner.text(id, name, text, level);
        texts.set(id, { text, level });
      }, () => {
        const on = texts.get(id);
        return on !== undefined && (blank(on.text) ? blank(text) : on.text === text && on.level === level);
      });
    },
    picture(id, name, png, due = clock.now()) {
      return write('picture', name, png.length, LANE.picture + LANE.byte * png.length, due, async () => {
        await inner.picture(id, name, png);
        pictures.set(id, png);
      }, () => {
        const on = pictures.get(id);
        return on !== undefined && on.length === png.length && on.every((b, i) => b === png[i]);
      });
    },
    drop(what) {
      tally.drop++;
      log(`fidget:lane drop ${what}`);
    },
    heldRedraw() {
      log('fidget:lane held-redraw');
    },
  };
}
