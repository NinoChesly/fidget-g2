import { getTextWidth, measureTextWrap } from '@evenrealities/pretext';
import type { Art, Bridge, Level, Mark, Page, PictureBox, Screen, TextBox } from './types';

export interface Measure { width(text: string): number; lines(text: string, width: number): number }

export const pretextMeasure: Measure = {
  width: (text) => getTextWidth(text),
  lines: (text, width) => measureTextWrap(text, width).lineCount,
};

const CUT = '…';
// what a cut line should not end on before its …: spaces, and the punctuation that would sit against it
const TRAILING = /[\s,.;:!?·\-–]+$/u;

// The largest n in [lo, hi] for which ok(n) holds, given that ok(lo) holds and ok is true up to some point and false after.
function largest(lo: number, hi: number, ok: (n: number) => boolean): number {
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ok(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function fit(measure: Measure, text: string, width: number, maxLines: number): string {
  // the wrap measure leaves out leading spaces, which a title with a mark has, so one line is also held to its width
  const fits = (s: string) => measure.lines(s, width) <= maxLines && (maxLines > 1 || measure.width(s) <= width);
  if (text === '' || fits(text)) return text;
  const ended = (s: string) => s.replace(TRAILING, '') + CUT;

  // words at the even places, the exact space between them at the odd ones, so double spaces and leading spaces survive
  const parts = text.split(/(\s+)/u);
  const words = parts.flatMap((part, i) => (i % 2 === 0 && part !== '' ? [i] : []));
  if (words.length === 0) return '';
  const upTo = (count: number) => parts.slice(0, words[count - 1] + 1).join('');

  const kept = largest(0, words.length - 1, (count) => fits(ended(upTo(count))));
  const dropped = parts[words[kept]];
  if (kept > 0 && measure.width(dropped) <= width) return ended(upTo(kept));

  // the next word could never fit on a line of its own (a long name, a link), so it is cut at a letter instead
  const before = parts.slice(0, words[kept]).join('');
  const letters = Array.from(dropped);
  const withLetters = (count: number) => before + letters.slice(0, count).join('') + CUT;
  const shown = largest(0, letters.length - 1, (count) => count === 0 || fits(withLetters(count)));
  if (shown > 0) return withLetters(shown);
  return kept > 0 ? ended(upTo(kept)) : CUT;
}

/** How many characters of a text the words box shows before its cut: all of them when it fits its four lines. */
export function wordsShown(measure: Measure, text: string): number {
  const whole = fit(measure, text, WIDE.cut, WORDS_LINES);
  return whole === text ? text.length : whole.length - CUT.length;
}

/**
 * Words that are still appearing, broken into lines where the whole text breaks, so a word being typed
 * never starts at the end of one line and jumps to the next when it no longer fits.
 * Once the shown text reaches the whole text's cut, the cut text is shown.
 */
function shownWords(measure: Measure, shown: string, full: string, width: number, maxLines: number): string {
  const whole = fit(measure, full, width, maxLines);
  if (shown === full || shown === whole) return whole;
  const body = whole === full ? full : whole.slice(0, -CUT.length);
  if (!body.startsWith(shown)) return full.startsWith(shown) ? whole : fit(measure, shown, width, maxLines);
  let out = '';
  let from = 0;
  let lines = 1;
  for (const m of body.matchAll(/(\s*)(\S+)/gu)) {
    const start = (m.index ?? 0) + m[1].length;
    if (start >= shown.length) break;
    const needs = measure.lines(body.slice(0, start + m[2].length), width);
    if (needs > lines && m[1] !== '') {
      out += `${shown.slice(from, m.index)}\n`;
      from = start;
    }
    lines = needs;
  }
  return out + shown.slice(from);
}

const EDGE = 8;
const LINE = 27;
const BODY = 44;
const TITLE = { y: 5, w: 330, h: 30, cut: 324 };
const RIGHT = { end: 568, y: 5, h: 30, slack: 6, cut: 200 };
const WIDE = { w: 560, cut: 556 };
const WORDS_LINES = 4;
const ROW = 30;
const HINT = { y: 258, w: 360, cut: 356, level: 1 as Level };
const FIDGET = { x: 376, y: 218, w: 192, h: 64 };
const MARK = { x: 8, y: 9, w: 20, h: 20 };

interface Drawn {
  page: Page;
  layout: string;            // every box's id, place, size and stacking, and the menu: when it changes, the page is sent whole
  fidget: string | null;     // what Fidget's picture shows
  mark: string | null;       // what the mark's picture shows
  screen: Screen;
}

function lay(screen: Screen, measure: Measure): Drawn {
  const one = (text: string, width: number) => fit(measure, text, width, 1);
  const lines = Math.max(1, measure.lines(fit(measure, screen.words.full, WIDE.cut, WORDS_LINES), WIDE.cut));
  const right = one(screen.right.text, RIGHT.cut);
  const rightWidth = Math.ceil(measure.width(right));

  type Box<T> = Omit<T, 'z'>;
  const pictures: Box<PictureBox>[] = [];
  if (screen.fidget) pictures.push({ id: 20, name: 'fidget', ...FIDGET });
  if (screen.title.mark) pictures.push({ id: 21, name: 'mark', ...MARK });

  const texts: Box<TextBox>[] = [
    { id: 1, name: 'title', x: EDGE, y: TITLE.y, w: TITLE.w, h: TITLE.h, text: one(screen.title.text, TITLE.cut), level: screen.title.level, capture: true },
  ];
  if (right !== '') {
    texts.push({ id: 2, name: 'right', x: RIGHT.end - rightWidth, y: RIGHT.y, w: rightWidth + RIGHT.slack, h: RIGHT.h, text: right, level: screen.right.level });
  }
  texts.push(
    { id: 3, name: 'words', x: EDGE, y: BODY, w: WIDE.w, h: LINE * lines + 3, text: shownWords(measure, screen.words.text, screen.words.full, WIDE.cut, WORDS_LINES), level: screen.words.level },
    { id: 4, name: 'under', x: EDGE, y: BODY + LINE * lines + 6, w: WIDE.w, h: ROW, text: one(screen.under.text, WIDE.cut), level: screen.under.level },
    { id: 5, name: 'step', x: EDGE, y: BODY + LINE * (lines + 1) + 6, w: WIDE.w, h: ROW, text: one(screen.step.text, WIDE.cut), level: screen.step.level },
    { id: 7, name: 'hint', x: EDGE, y: HINT.y, w: HINT.w, h: ROW, text: one(screen.hint, HINT.cut), level: HINT.level },
  );

  // stacking without gaps: pictures lowest, from 0; a page with no picture starts at 1
  let z = pictures.length > 0 ? 0 : 1;
  const page: Page = {
    pictures: pictures.map((box) => ({ ...box, z: z++ })),
    texts: texts.map(({ capture, ...box }) => ({ ...box, z: z++, ...(capture ? { capture } : {}) })),
    menu: screen.menu.map((item) => ({ ...item })),
  };
  const layout = JSON.stringify([
    page.pictures,
    page.texts.map(({ id, x, y, w, h, z: stack, capture }) => [id, x, y, w, h, stack, capture === true]),
    page.menu,
  ]);
  const { fidget } = screen;
  const mark: Mark = screen.title.mark;
  return {
    page,
    layout,
    fidget: fidget ? `${fidget.pose} ${fidget.frame} ${fidget.dim}` : null,
    mark: mark ? `${mark} ${screen.title.markLevel}` : null,
    screen,
  };
}

export function createRenderer(
  bridge: Pick<Bridge, 'page' | 'text' | 'picture'>,
  art: Art,
  measure: Measure,
): { show(screen: Screen): Promise<void>; reset(): void } {
  let last: Drawn | null = null;
  let waiting: Screen | null = null;
  let callers: (() => void)[] = [];
  let drawing = false;

  const fidgetPicture = (drawn: Drawn) => {
    const { pose, frame, dim } = drawn.screen.fidget!;
    return bridge.picture(20, 'fidget', art.pose(pose, frame, dim));
  };
  const markPicture = (drawn: Drawn) => bridge.picture(21, 'mark', art.mark(drawn.screen.title.mark!, drawn.screen.title.markLevel));

  async function draw(screen: Screen): Promise<void> {
    const next = lay(screen, measure);
    const before = last;
    last = next;   // set before the calls go out, so a reset() made while they run is not undone
    if (!before || before.layout !== next.layout) {
      await bridge.page(next.page);
      // the mark first: it belongs to the title, which is the first thing to light up
      if (next.mark) await markPicture(next);
      if (next.fidget) await fidgetPicture(next);
      return;
    }
    const changed = next.page.texts.filter((box) => {
      const old = before.page.texts.find((b) => b.id === box.id);
      return !old || old.text !== box.text || old.level !== box.level;
    });
    // The boxes that empty go first: between calls the lens shows the old card thinning out, never a new title over old lines.
    const ordered = [...changed.filter((box) => box.text === ''), ...changed.filter((box) => box.text !== '')];
    for (const box of ordered) await bridge.text(box.id, box.name, box.text, box.level);
    if (next.fidget && next.fidget !== before.fidget) await fidgetPicture(next);
    if (next.mark && next.mark !== before.mark) await markPicture(next);
  }

  async function pump(): Promise<void> {
    drawing = true;
    while (waiting) {
      const screen = waiting;
      const done = callers;
      waiting = null;
      callers = [];
      try {
        await draw(screen);
      } catch {
        last = null;   // what the lens holds is unknown, so the next screen goes out whole
      }
      for (const resolve of done) resolve();
    }
    drawing = false;
  }

  return {
    show(screen) {
      waiting = screen;
      const shown = new Promise<void>((resolve) => callers.push(resolve));
      if (!drawing) void pump();
      return shown;
    },
    reset() {
      last = null;
    },
  };
}
