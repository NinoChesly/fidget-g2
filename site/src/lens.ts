// The lens on the page: the app's own mirror, renderer and stage, fed canned cards as the gallery feeds them. Nothing
// here is drawn by hand: every pixel is what the glasses would be sent.

import { art } from '../../glasses/src/art';
import { createClock } from '../../glasses/src/clock';
import type { Writer } from '../../glasses/src/lane';
import { createMirror, type Mirror } from '../../glasses/src/mirror';
import { createRenderer, pretextMeasure, wordsShown } from '../../glasses/src/renderer';
import { motionFor, screenFor } from '../../glasses/src/screens';
import { playSplash, SPLASH, splashPage } from '../../glasses/src/splash';
import { createStage } from '../../glasses/src/stage';
import { tourArt } from '../../glasses/src/tour-art';
import type { Card } from '../../glasses/src/types';

/** A card, and how long it stays before the next one comes. The last one stays. */
export interface Beat { card: Card; ms: number }

/** A writer that draws every page, text and picture on each of the mirrors, at once. */
export function mirrorWriter(mirrors: Mirror[]): Writer {
  return {
    async page(page) {
      for (const m of mirrors) m.page(page);
    },
    async text(id, _name, text, level) {
      for (const m of mirrors) m.text(id, text, level);
    },
    async picture(id, _name, png) {
      for (const m of mirrors) m.picture(id, png);
    },
  };
}

export interface Lens {
  /** Plays the beats in order on the lens's own clock; with loop, from the first again after the last one's time. A new
   *  play takes the place of the one before it. */
  play(beats: Beat[], loop?: boolean): void;
  /** Holds the beats where they are (the card on the lens stays), or lets them go on from there. */
  pause(on: boolean): void;
  /** Shows where the beats end, at once: every letter typed, every line under them, Fidget at rest. */
  settle(beats: Beat[]): Promise<void>;
}

/**
 * One lens, shown on every mirror given. `now` is the moment the cards' times are read against (a promise's "tonight"),
 * so the page says the same at any hour; the letters themselves run on a real clock.
 */
export function createLens(mirrors: Mirror[], now: Date): Lens {
  const clock = createClock();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  let stage: ReturnType<typeof createStage> | null = null;
  const renderer = createRenderer(mirrorWriter(mirrors), art, pretextMeasure, {
    clock,
    freeze: (on) => stage?.freeze(on),
    landed: () => stage?.landed(),
  });
  stage = createStage({
    show: (screen) => void renderer.show(screen),
    clock,
    screen: (card) => screenFor(card, { now, zone, listen: 'always', record: false }),
    motion: motionFor,
    frames: art.frames,
    visible: (full) => wordsShown(pretextMeasure, full),
    caughtUp: renderer.caughtUp,
  });
  const on = stage;
  let cancel: (() => void) | null = null;   // the next beat's wake-up
  let paused = false;
  let resume: (() => void) | null = null;   // the beat that came due while paused

  return {
    play(beats, loop = false) {
      cancel?.();
      cancel = null;
      let i = 0;
      const next = (): void => {
        cancel = null;
        if (paused) {
          resume = next;
          return;
        }
        if (i >= beats.length && loop) i = 0;
        const beat = beats[i++];
        if (beat === undefined) return;
        on.set(beat.card);
        if (loop || i < beats.length) cancel = clock.after(beat.ms, next);
      };
      next();
    },

    pause(hold) {
      paused = hold;
      if (hold || resume === null) return;
      const go = resume;
      resume = null;
      go();
    },

    async settle(beats) {
      const turn = () => new Promise<void>((done) => setTimeout(done, 0));
      for (const beat of beats) {
        on.set(beat.card);
        await turn();
        clock.shift(beat.ms);
        await turn();
      }
      // long enough for every letter, the lines under them and Fidget's loops to have come and gone
      for (let k = 0; k < 4; k++) {
        clock.shift(15_000);
        await turn();
      }
    },
  };
}

/**
 * Fidget's start, as the app plays it on every start (its own splash, written straight to the lens): he rises, his name
 * lands, he flicks his tail and the line comes; here it stays there, and the fade that ends it on glasses never lands.
 * Still: the moment the line has come, at once.
 */
export async function splash(mirrors: Mirror[], still: boolean): Promise<void> {
  const writer = mirrorWriter(mirrors);
  const { fidget, name, line } = SPLASH;
  if (still) {
    await writer.page(splashPage([]));
    await writer.picture(fidget.id, fidget.name, tourArt.splash('fidget'));
    await writer.picture(name.id, name.name, tourArt.splash('name'));
    await writer.text(line.id, line.name, SPLASH.text, SPLASH.level);
    return;
  }
  let held = false;   // the line has come: nothing after it is drawn
  const holding: Writer = {
    page: async (page) => (held ? undefined : writer.page(page)),
    picture: async (id, label, png) => (held ? undefined : writer.picture(id, label, png)),
    async text(id, label, text, level) {
      if (held) return;
      await writer.text(id, label, text, level);
      if (text === SPLASH.text && level === SPLASH.level) held = true;
    },
  };
  await playSplash(holding, createClock(), []);
}

/** A mirror of the lens, ready to be put on the page. */
export function lensMirror(): Mirror {
  return createMirror(pretextMeasure);
}
