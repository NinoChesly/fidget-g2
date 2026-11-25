// G0, the splash on every start: Fidget at four times his size rises from behind his twig, his name lands in three
// writes, he flicks his tail, the line comes, and after a moment it all fades. Written straight to the lens, before the
// renderer has drawn anything; it ends on a lens that is nearly dark, so the next page's flash goes unseen.

import type { Clock } from './clock';
import type { Writer } from './lane';
import { tourArt } from './tour-art';
import type { Level, Page } from './types';
import { decodePng, encodeGrey, LADDER, type Grey } from './yard';

export const SPLASH = {
  fidget: { id: 24, name: 'sfidget', x: 104, y: 72, w: 160, h: 134 },
  name: { id: 25, name: 'sname', x: 264, y: 96, w: 212, h: 110 },
  line: { id: 1, name: 'sline', x: 264, y: 164, w: 240, h: 30 },
  text: "Say it. I'll handle it.",
  level: 2 as Level,
} as const;

// His picture: the body stands on rows 0 to 123, the twig on rows 130 and 131. The tail is what stands left of x 66
// above row 60 and left of x 54 below it.
const BODY_ROWS = 124;
const RISE = [48, 20, 0];             // how far below its place the body is, write by write
const TAIL = { above: 60, wide: 66, narrow: 54, flick: 3 };
// His name: F, i, d, g, e and t stand in these columns, over rows 0 to 99; the ground under it is on the rows below.
const LETTER_ENDS = [31, 47, 87, 127, 167, 199];
const NAME_ROWS = 100;
const LANDS = [2, 4, 6];              // letters shown, write by write: Fi, Fidg, Fidget
// When each write goes, in ms from the first page. On glasses each write takes its own time too; the plan never runs ahead of it.
const AT = { rise: 0, step: 140, name: 420, nameStep: 130, flick: 840, flickBack: 1000, line: 1160, fade: 1940, fadeStep: 160 };

/** A copy of a picture with a pixel function applied. */
function remake(src: Grey, fn: (x: number, y: number) => number): Grey {
  const grey = new Uint8Array(src.w * src.h);
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) grey[y * src.w + x] = fn(x, y);
  return { w: src.w, h: src.h, grey };
}

const at = (g: Grey, x: number, y: number): number => (x < 0 || y < 0 || x >= g.w || y >= g.h ? 0 : g.grey[y * g.w + x]);

/** One grey stepped `n` rungs down the lens's ladder (255, 85, 34, 17), then black. */
export function dimmed(v: number, n: number): number {
  if (v === 0 || n === 0) return v;
  let i = LADDER.findIndex((rung, k) => rung >= v && (k === LADDER.length - 1 || LADDER[k + 1] < v));
  if (i < 0) i = 0;
  const to = i + n;
  return to < LADDER.length ? LADDER[to] : 0;
}

/** His body `d` px below its place, hidden behind the twig, the twig where it is. */
function risen(src: Grey, d: number): Grey {
  return remake(src, (x, y) => (y >= BODY_ROWS ? at(src, x, y) : at(src, x, y - d)));
}

/** His tail flicked up. */
function flicked(src: Grey): Grey {
  const tail = (x: number, y: number) => y < BODY_ROWS && x < (y < TAIL.above ? TAIL.wide : TAIL.narrow);
  return remake(src, (x, y) => {
    if (tail(x, y + TAIL.flick)) return at(src, x, y + TAIL.flick);
    return tail(x, y) ? 0 : at(src, x, y);
  });
}

/** His name up to its n-th letter, the ground under it whole. */
function lettered(src: Grey, n: number): Grey {
  const end = LETTER_ENDS[n - 1];
  return remake(src, (x, y) => (y >= NAME_ROWS || x <= end ? at(src, x, y) : 0));
}

function faded(src: Grey, n: number): Grey {
  return remake(src, (x, y) => dimmed(at(src, x, y), n));
}

const png = (g: Grey) => encodeGrey(g.w, g.h, g.grey);

/** The splash's pictures, made once. */
export async function splashFrames(): Promise<{ rise: Uint8Array[]; name: Uint8Array[]; flick: Uint8Array; fidget: Uint8Array; fade: [Uint8Array, Uint8Array][] }> {
  const fidget = await decodePng(tourArt.splash('fidget'));
  const name = await decodePng(tourArt.splash('name'));
  return {
    rise: await Promise.all(RISE.map((d) => png(risen(fidget, d)))),
    name: await Promise.all(LANDS.map((n) => png(lettered(name, n)))),
    flick: await png(flicked(fidget)),
    fidget: tourArt.splash('fidget'),
    fade: await Promise.all([1, 2].map(async (n) => [await png(faded(fidget, n)), await png(faded(name, n))] as [Uint8Array, Uint8Array])),
  };
}

/** The splash's page: his picture, his name and the line, all empty at first. */
export function splashPage(menu: Page['menu']): Page {
  const { fidget, name, line } = SPLASH;
  return {
    texts: [{ ...line, text: '', level: SPLASH.level, z: 2, capture: true }],
    pictures: [{ ...fidget, z: 0 }, { ...name, z: 1 }],
    menu: menu.map((m) => ({ ...m })),
  };
}

/** Plays the splash on the lens. Resolves once it has faded; the lens is then nearly dark. */
export async function playSplash(writer: Writer, clock: Clock, menu: Page['menu'], frames = splashFrames()): Promise<void> {
  const f = await frames;
  const start = clock.now();
  const until = (ms: number) => new Promise<void>((resolve) => {
    const wait = start + ms - clock.now();
    if (wait <= 0) resolve();
    else clock.after(wait, resolve);
  });
  const { fidget, name, line } = SPLASH;
  await writer.page(splashPage(menu));
  for (const [i, picture] of f.rise.entries()) {
    await until(AT.rise + i * AT.step);
    await writer.picture(fidget.id, fidget.name, picture);
  }
  for (const [i, picture] of f.name.entries()) {
    await until(AT.name + i * AT.nameStep);
    await writer.picture(name.id, name.name, picture);
  }
  await until(AT.flick);
  await writer.picture(fidget.id, fidget.name, f.flick);
  await until(AT.flickBack);
  await writer.picture(fidget.id, fidget.name, f.fidget);
  await until(AT.line);
  await writer.text(line.id, line.name, SPLASH.text, SPLASH.level);
  for (const [i, [him, his]] of f.fade.entries()) {
    await until(AT.fade + i * AT.fadeStep);
    await writer.text(line.id, line.name, SPLASH.text, (1 - i) as Level);
    await writer.picture(fidget.id, fidget.name, him);
    await writer.picture(name.id, name.name, his);
  }
  await until(AT.fade + 2 * AT.fadeStep);
}
