import { getTextWidth, measureTextWrap } from '@evenrealities/pretext';
import type { Art, Bridge, Chat, Level, Mark, Page, PictureBox, Screen, TextBox } from './types';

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
const ABOVE_CARDS_LINES = 2;   // words above a chat's cards, such as a new message's gist
const ROW = 30;
const HINT = { y: 258, w: 360, cut: 356, level: 1 as Level };
const FIDGET = { x: 376, y: 218, w: 192, h: 64 };
const MARK = { x: 8, y: 9, w: 20, h: 20 };
// The home card, whose boxes the dark page also holds: the line under the title, then, a little apart from it, a words box of four lines whatever its text.
const HOME = { lead: BODY, words: BODY + ROW + 12 };

// A message view's cards, as in the chat look the owner chose: a 1 px border with 6 px corners and 4 px of padding,
// so a one-line card is 37 px tall; two spaces before every line give the room inside, the same on both sides.
const CARD = { border: 1, radius: 6, padding: 4, widest: 442, gap: 6, top: BODY, bottom: 212, most: 4 };
const CARD_INSET = CARD.border + CARD.padding;
const INDENT = '  ';
const TIME = { room: 27, slack: 6 };   // the time line under the source card takes one line before the next card's gap

type Box<T> = Omit<T, 'z'>;

/** A greedy wrap at spaces, each line at most the widest a card holds; a word wider than that stays on a line of its own. */
function wrap(measure: Measure, words: string[]): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line === '' ? word : `${line} ${word}`;
    if (line !== '' && measure.width(next) > CARD.widest) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

/** Two lines as even as the words allow, so no word is left alone on the second; null when no split fits. */
function even(measure: Measure, words: string[]): string[] | null {
  let best: string[] | null = null;
  let widest = Infinity;
  for (let at = words.length - 1; at > 0; at--) {
    const pair = [words.slice(0, at).join(' '), words.slice(at).join(' ')];
    const w = Math.max(...pair.map((l) => measure.width(l)));
    if (w <= CARD.widest && w < widest) {
      best = pair;
      widest = w;
    }
  }
  return best;
}

/** A message as a card's lines: at most `most`, the last cut after a whole word with … when it does not fit. */
function cardLines(measure: Measure, text: string, most: number): string[] {
  const words = text.split(' ').filter((word) => word !== '');
  const lines = wrap(measure, words);
  if (lines.length === 2 && most >= 2) {
    const pair = even(measure, words);
    if (pair !== null) return pair;
  }
  const out: string[] = [];
  for (const [i, l] of lines.entries()) {
    if (i === most - 1 || measure.width(l) > CARD.widest) {
      out.push(fit(measure, lines.slice(i).join(' '), CARD.widest, 1));
      break;
    }
    out.push(l);
  }
  return out.length === 0 ? [''] : out;
}

/** The cards that fit between `top` and y 212, the ones least worth keeping given way, in their order, with their lines as the lens shows them. */
function keptCards(chat: Chat, measure: Measure, time: string, top: number) {
  const room = CARD_INSET + measure.width(INDENT);
  const cards = chat.cards.map((card, i) => {
    const lines = cardLines(measure, card.text, card.lines);
    const w = Math.ceil(Math.max(...lines.map((l) => measure.width(l)))) + 2 * room;
    return { card, i, lines, w, h: LINE * lines.length + 2 * CARD_INSET };
  });
  const height = (shown: typeof cards) =>
    shown.reduce((sum, c) => sum + c.h + (c.i === chat.source && time !== '' ? TIME.room : 0), 0) + CARD.gap * (shown.length - 1);
  let shown = [...cards].sort((a, b) => b.card.keep - a.card.keep).slice(0, CARD.most);
  while (shown.length > 1 && height(shown) > CARD.bottom - top) shown = shown.slice(0, -1);
  return shown.sort((a, b) => a.i - b.i);
}

/** The words of each card a message view keeps on the lens, as they are cut and without the …, in their order. */
export function chatOnLens(chat: Chat, measure: Measure): string[] {
  const time = fit(measure, chat.time.text, WIDE.cut, 1);
  return keptCards(chat, measure, time, CARD.top).map((c) => {
    const text = c.lines.join(' ');
    return text.endsWith(CUT) ? text.slice(0, -CUT.length) : text;
  });
}

/** The cards between `top` and y 212, the ones least worth keeping given way, and the time line under the source card. */
function layChat(chat: Chat, measure: Measure, top: number): Box<TextBox>[] {
  const room = CARD_INSET + measure.width(INDENT);
  const time = fit(measure, chat.time.text, WIDE.cut, 1);
  const shown = keptCards(chat, measure, time, top);
  const boxes: Box<TextBox>[] = [];
  let y = top;
  for (const [n, c] of shown.entries()) {
    const x = c.card.mine ? RIGHT.end - c.w : EDGE;
    boxes.push({
      id: 8 + n, name: `card${n + 1}`, x, y, w: c.w, h: c.h,
      text: c.lines.map((l) => INDENT + l).join('\n'), level: c.card.level,
      border: { width: CARD.border, color: c.card.border, radius: CARD.radius, padding: CARD.padding },
    });
    y += c.h;
    if (c.i === chat.source && time !== '') {
      const w = Math.ceil(measure.width(time));
      boxes.push({ id: 6, name: 'time', x: c.card.mine ? RIGHT.end - room - w : EDGE + room, y, w: w + TIME.slack, h: ROW, text: time, level: chat.time.level });
      y += TIME.room;
    }
    y += CARD.gap;
  }
  return boxes;
}

interface Drawn {
  page: Page;
  layout: string;            // every box's id, place, size and stacking, and the menu: when it changes, the page is sent whole
  fidget: string | null;     // what Fidget's picture shows
  mark: string | null;       // what the mark's picture shows
  screen: Screen;
}

/** The home card's boxes, the same for every text, so the dark page, the home card and its words are writes into one page. */
function layHome(screen: Screen, measure: Measure): { texts: Box<TextBox>[]; pictures: Box<PictureBox>[] } {
  const lead = screen.lead ?? { text: '', level: 0 };
  return {
    pictures: [{ id: 20, name: 'fidget', ...FIDGET }],
    texts: [
      { id: 1, name: 'title', x: EDGE, y: TITLE.y, w: TITLE.w, h: TITLE.h, text: fit(measure, screen.title.text, TITLE.cut, 1), level: screen.title.level, capture: true },
      { id: 4, name: 'lead', x: EDGE, y: HOME.lead, w: WIDE.w, h: ROW, text: fit(measure, lead.text, WIDE.cut, 1), level: lead.level },
      { id: 3, name: 'words', x: EDGE, y: HOME.words, w: WIDE.w, h: LINE * WORDS_LINES + 3, text: shownWords(measure, screen.words.text, screen.words.full, WIDE.cut, WORDS_LINES), level: screen.words.level },
      { id: 7, name: 'hint', x: EDGE, y: HINT.y, w: HINT.w, h: ROW, text: fit(measure, screen.hint, HINT.cut, 1), level: HINT.level },
    ],
  };
}

function lay(screen: Screen, measure: Measure): Drawn {
  if (screen.home === true) return drawn(screen, layHome(screen, measure));
  const one = (text: string, width: number) => fit(measure, text, width, 1);
  const lines = Math.max(1, measure.lines(fit(measure, screen.words.full, WIDE.cut, WORDS_LINES), WIDE.cut));
  const right = one(screen.right.text, RIGHT.cut);
  const rightWidth = Math.ceil(measure.width(right));

  const pictures: Box<PictureBox>[] = [];
  if (screen.fidget) pictures.push({ id: 20, name: 'fidget', ...FIDGET });
  if (screen.title.mark) pictures.push({ id: 21, name: 'mark', ...MARK });

  const texts: Box<TextBox>[] = [
    { id: 1, name: 'title', x: EDGE, y: TITLE.y, w: TITLE.w, h: TITLE.h, text: one(screen.title.text, TITLE.cut), level: screen.title.level, capture: true },
  ];
  if (right !== '') {
    texts.push({ id: 2, name: 'right', x: RIGHT.end - rightWidth, y: RIGHT.y, w: rightWidth + RIGHT.slack, h: RIGHT.h, text: right, level: screen.right.level });
  }
  if (screen.chat) {
    let top = CARD.top;
    if (screen.words.full !== '') {
      const above = Math.max(1, measure.lines(fit(measure, screen.words.full, WIDE.cut, ABOVE_CARDS_LINES), WIDE.cut));
      const text = shownWords(measure, screen.words.text, screen.words.full, WIDE.cut, ABOVE_CARDS_LINES);
      texts.push({ id: 3, name: 'words', x: EDGE, y: BODY, w: WIDE.w, h: LINE * above + 3, text, level: screen.words.level });
      top = BODY + LINE * above + 3 + CARD.gap;
    }
    texts.push(...layChat(screen.chat, measure, top));
  } else {
    texts.push(
      { id: 3, name: 'words', x: EDGE, y: BODY, w: WIDE.w, h: LINE * lines + 3, text: shownWords(measure, screen.words.text, screen.words.full, WIDE.cut, WORDS_LINES), level: screen.words.level },
      { id: 4, name: 'under', x: EDGE, y: BODY + LINE * lines + 6, w: WIDE.w, h: ROW, text: one(screen.under.text, WIDE.cut), level: screen.under.level },
      { id: 5, name: 'step', x: EDGE, y: BODY + LINE * (lines + 1) + 6, w: WIDE.w, h: ROW, text: one(screen.step.text, WIDE.cut), level: screen.step.level },
    );
  }
  texts.push({ id: 7, name: 'hint', x: EDGE, y: HINT.y, w: HINT.w, h: ROW, text: one(screen.hint, HINT.cut), level: HINT.level });
  return drawn(screen, { texts, pictures });
}

/** A screen's boxes as a page, stacked, with what its pictures show. */
function drawn(screen: Screen, { texts, pictures }: { texts: Box<TextBox>[]; pictures: Box<PictureBox>[] }): Drawn {
  // stacking without gaps: pictures lowest, from 0; a page with no picture starts at 1
  let z = pictures.length > 0 ? 0 : 1;
  const page: Page = {
    pictures: pictures.map((box) => ({ ...box, z: z++ })),
    texts: texts.map(({ capture, ...box }) => ({ ...box, z: z++, ...(capture ? { capture } : {}) })),
    menu: screen.menu.map((item) => ({ ...item })),
  };
  const layout = JSON.stringify([
    page.pictures,
    page.texts.map(({ id, x, y, w, h, z: stack, capture, border }) => [id, x, y, w, h, stack, capture === true, border ?? null]),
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
