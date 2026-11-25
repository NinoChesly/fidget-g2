import { getTextWidth, measureTextWrap } from '@evenrealities/pretext';
import type { LaneNotes, Writer } from './lane';
import type { Art, Chat, Dim, Level, Line, Page, PoseName, Screen, TextBox } from './types';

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
const END = 568;           // everything on the lens ends by here
const LINE = 27;
const BODY = 44;
const ROW = 30;
const TITLE = { y: 5, w: 330, h: 30, cut: 324 };
// The network or `{i} of {n}` in a fixed box, pushed right with the nearest number of 5 px spaces (the font has no
// narrower blank glyph), so its advance ends at x 572 within 2.5 px and the ink of its last letter, 3 to 5 px inside the
// advance, ends near x 568. The box is 204 px wide so a label rounded up never wraps out of sight; it ends at the screen's edge.
const RIGHT = { x: 372, y: 5, w: 204, h: 30, cut: 200, end: 200 };
const WIDE = { w: 560, cut: 556 };
const WORDS_LINES = 4;
const ABOVE_CARDS_LINES = 2;   // words above a chat's cards, such as a new message's gist
// The under, step and more boxes all stand at y 50 and are tall enough for six rows of 27 px: each pushes its line
// down to its row with empty rows before it, so a line moves with a text write, never with a new page.
const LINES = { y: 50, h: 165 };
const HINT = { y: 258, w: 360, cut: 356, level: 1 as Level };
const HOME_LINES = 4;      // the home card's words, on the rows under its state
const BAR = '▄';           // a band 11 px tall, 20 px a glyph, with no gap between glyphs
const BARS = [22, 18, 11];
const FIDGET = { id: 20, name: 'fidget', x: 376, y: 218, w: 192, h: 64 };
const MARK = { id: 21, name: 'mark', x: 8, y: 9, w: 20, h: 20 };
const METER = { id: 22, name: 'meter', x: 528, y: 9, w: 40, h: 20 };
const ID = { title: 1, right: 2, words: 3, under: 4, step: 5, more: 6, hint: 7 } as const;
const AT_REST = '111';     // the meter's five dots
const PULSE: Level[] = [3, 2, 1, 2, 3, 4];   // a failed card's title, once, one write a step
const BOTTOM_UP: number[] = [ID.hint, ID.more, ID.step, ID.under, ID.right];   // how an old card's lines empty
const AFTER_TITLE: number[] = [ID.right, ID.under, ID.step];                     // how a new card's lines come

// A message view's cards, as in the chat look the owner chose: a 1 px border with 6 px corners and 4 px of padding,
// so a one-line card is 37 px tall; two spaces before every line give the room inside, the same on both sides.
const CARD = { border: 1, radius: 6, padding: 4, widest: 442, gap: 6, top: BODY, bottom: 212, most: 4 };
const CARD_INSET = CARD.border + CARD.padding;
const INDENT = '  ';
const TIME = { room: 27, slack: 6 };   // the time line under the source card takes one line before the next card's gap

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
function layChat(chat: Chat, measure: Measure, top: number): Omit<TextBox, 'z'>[] {
  const room = CARD_INSET + measure.width(INDENT);
  const time = fit(measure, chat.time.text, WIDE.cut, 1);
  const shown = keptCards(chat, measure, time, top);
  const boxes: Omit<TextBox, 'z'>[] = [];
  let y = top;
  for (const [n, c] of shown.entries()) {
    const x = c.card.mine ? END - c.w : EDGE;
    boxes.push({
      id: 8 + n, name: `card${n + 1}`, x, y, w: c.w, h: c.h,
      text: c.lines.map((l) => INDENT + l).join('\n'), level: c.card.level,
      border: { width: CARD.border, color: c.card.border, radius: CARD.radius, padding: CARD.padding },
    });
    y += c.h;
    if (c.i === chat.source && time !== '') {
      const w = Math.ceil(measure.width(time));
      boxes.push({ id: 6, name: 'time', x: c.card.mine ? END - room - w : EDGE + room, y, w: w + TIME.slack, h: ROW, text: time, level: chat.time.level });
      y += TIME.room;
    }
    y += CARD.gap;
  }
  return boxes;
}

/** The newest words of a text that fit one line of `width`, cut at the start with …. */
function tail(measure: Measure, text: string, width: number): string {
  if (measure.width(text) <= width) return text;
  const words = text.split(' ').filter((w) => w !== '');
  for (let i = 1; i < words.length; i++) {
    const shown = `${CUT}${words.slice(i).join(' ')}`;
    if (measure.width(shown) <= width) return shown;
  }
  return fit(measure, `${CUT}${words.at(-1) ?? ''}`, width, 1);
}

/** A label pushed to the right end of its fixed box with spaces. */
function pushedRight(measure: Measure, text: string): string {
  const shown = fit(measure, text, RIGHT.cut, 1);
  if (shown === '') return '';
  const space = measure.width(' ');
  const width = measure.width(shown);
  const n = Math.max(0, Math.round((RIGHT.end - width) / space));
  return ' '.repeat(n * space + width > RIGHT.w ? n - 1 : n) + shown;
}

/** Empty rows that push a line down to row `n` of its box. */
const rows = (n: number): string => ' \n'.repeat(n);

const blank = (text: string): boolean => text.trim() === '';

type Text = Omit<TextBox, 'z'>;

/** What the stage wants on the lens, laid out. */
interface Want {
  layout: string;            // 'shared', or the chat look's boxes: when it changes, a page is needed
  texts: Text[];             // in the order the eye reads them, which is also their stacking
  menu: Page['menu'];
  fidget: string | null;     // what Fidget's picture shows, as `${pose} ${frame} ${dim}`
  mark: string | null;       // what the mark shows, as `${mark} ${level}`
  screen: Screen;
}

/** The shared page: dark, the splash, home, every catch, draft, sent card and answer, each as text in the same boxes. */
function layShared(screen: Screen, measure: Measure): Text[] {
  const one = (text: string, width: number) => fit(measure, text, width, 1);
  const box = (id: number, name: string, y: number, h: number, w: number, text: string, level: Level): Text => ({ id, name, x: EDGE, y, w, h, text, level });
  const title: Text = { ...box(ID.title, 'title', TITLE.y, TITLE.h, TITLE.w, one(screen.title.text, TITLE.cut), screen.title.level), capture: true };
  const right: Text = { id: ID.right, name: 'right', x: RIGHT.x, y: RIGHT.y, w: RIGHT.w, h: RIGHT.h, text: pushedRight(measure, screen.right.text), level: screen.right.level };
  const line = (id: number, name: string, row: number, l: Line): Text =>
    box(id, name, LINES.y, LINES.h, WIDE.w, l.text === '' ? '' : rows(row) + one(l.text, WIDE.cut), l.level);
  const hint = box(ID.hint, 'hint', HINT.y, ROW, HINT.w, one(screen.hint, HINT.cut), HINT.level);
  const wordsBox = (text: string, level: Level) => box(ID.words, 'words', BODY, LINE * WORDS_LINES + 3, WIDE.w, text, level);

  if (screen.lead !== undefined) {
    // The home card: its state on the words row, then its words, or three bars where they will be, on the rows under it.
    const bars = screen.bars;
    const answer = screen.words.full === '' ? '' : rows(1) + shownWords(measure, screen.words.text, screen.words.full, WIDE.cut, HOME_LINES);
    const bar = (i: number): string => (bars === undefined ? '' : rows(i + 1) + BAR.repeat(BARS[i]));
    return [
      title,
      right,
      wordsBox(one(screen.lead.text, WIDE.cut), screen.lead.level),
      box(ID.under, 'under', LINES.y, LINES.h, WIDE.w, bars === undefined ? answer : bar(0), bars === undefined ? screen.words.level : bars[0]),
      box(ID.step, 'step', LINES.y, LINES.h, WIDE.w, bar(1), bars?.[1] ?? 0),
      box(ID.more, 'more', LINES.y, LINES.h, WIDE.w, bar(2), bars?.[2] ?? 0),
      hint,
    ];
  }
  const lines = Math.max(1, measure.lines(fit(measure, screen.words.full, WIDE.cut, WORDS_LINES), WIDE.cut));
  return [
    title,
    right,
    wordsBox(shownWords(measure, screen.words.text, screen.words.full, WIDE.cut, WORDS_LINES), screen.words.level),
    line(ID.under, 'under', lines, screen.under),
    line(ID.step, 'step', lines + 1, screen.step),
    box(ID.more, 'more', LINES.y, LINES.h, WIDE.w, '', 0),
    hint,
  ];
}

/** The chat look: the title, the network, words above the cards when there are any, the cards, their time and the hint. */
function layChatLook(screen: Screen, chat: Chat, measure: Measure): Text[] {
  const texts: Text[] = [
    { id: ID.title, name: 'title', x: EDGE, y: TITLE.y, w: TITLE.w, h: TITLE.h, text: fit(measure, screen.title.text, TITLE.cut, 1), level: screen.title.level, capture: true },
  ];
  texts.push({ id: ID.right, name: 'right', x: RIGHT.x, y: RIGHT.y, w: RIGHT.w, h: RIGHT.h, text: pushedRight(measure, screen.right.text), level: screen.right.level });
  let top = CARD.top;
  if (screen.words.full !== '') {
    const above = Math.max(1, measure.lines(fit(measure, screen.words.full, WIDE.cut, ABOVE_CARDS_LINES), WIDE.cut));
    const text = shownWords(measure, screen.words.text, screen.words.full, WIDE.cut, ABOVE_CARDS_LINES);
    texts.push({ id: ID.words, name: 'words', x: EDGE, y: BODY, w: WIDE.w, h: LINE * above + 3, text, level: screen.words.level });
    top = BODY + LINE * above + 3 + CARD.gap;
  }
  texts.push(
    ...layChat(chat, measure, top),
    { id: ID.hint, name: 'hint', x: EDGE, y: HINT.y, w: HINT.w, h: ROW, text: fit(measure, screen.hint, HINT.cut, 1), level: HINT.level },
  );
  return texts;
}

function lay(screen: Screen, measure: Measure): Want {
  const texts = screen.chat === undefined ? layShared(screen, measure) : layChatLook(screen, screen.chat, measure);
  const layout = screen.chat === undefined
    ? 'shared'
    : JSON.stringify([...texts].sort((a, b) => a.id - b.id).map(({ id, x, y, w, h, border }) => [id, x, y, w, h, border ?? null]));
  const { fidget } = screen;
  const mark = screen.title.mark;
  return {
    layout,
    texts,
    menu: screen.menu,
    fidget: fidget ? `${fidget.pose} ${fidget.frame} ${fidget.dim}` : null,
    mark: mark ? `${mark} ${screen.title.markLevel}` : null,
    screen,
  };
}

/** A whole page of the wanted boxes: pictures lowest, then the texts in the order the eye reads them. */
function pageOf(want: Want): Page {
  const pictures = [FIDGET, MARK, METER].map((p, z) => ({ ...p, z }));
  const texts = want.texts.map(({ capture, ...box }, i) => ({ ...box, z: pictures.length + i, ...(capture ? { capture } : {}) }));
  return { texts, pictures, menu: want.menu.map((m) => ({ ...m })) };
}

type Picture = 'fidget' | 'mark' | 'meter';

interface Glass {
  layout: string;
  menu: string;
  texts: Map<number, { name: string; text: string; level: Level }>;
  pictures: Map<Picture, string>;   // what each picture shows; missing: nothing since the page
}

const NO_NOTES: LaneNotes = { drop: () => undefined, heldRedraw: () => undefined };

/**
 * The renderer as a lane scheduler: it keeps what the glass shows and what the stage wants, and after each write
 * sends the single most important difference, so a newer screen never waits for an older one to finish.
 * The order: a page when the boxes must change (never under a held finger); then the answer to the wearer; then words;
 * then the meter; then the mark; then changes of level that only draw the eye; then Fidget, who waits while words are due.
 */
export function createRenderer(
  writer: Writer,
  art: Art,
  measure: Measure,
  opts: { notes?: LaneNotes; now?: () => number } = {},
): { show(screen: Screen): Promise<void>; reset(): void; hold(on: boolean): void; meter(frame: string | null): void } {
  const notes = opts.notes ?? NO_NOTES;
  const now = opts.now ?? (() => Date.now());
  let glass: Glass | null = null;
  let want: Want | null = null;
  let held = false;
  let meterFrame: string | null = null;
  let running = false;
  let idle: (() => void)[] = [];
  let pulse: { title: string; k: number } | null = null;   // the title a pulse belongs to, and how many of its steps went out
  let turn: string | null = null;   // the title of a card that is turning into the next, until its status lines have landed too
  const dueSince = new Map<string, number>();

  const picture = (name: Picture, key: string): Uint8Array => {
    if (name !== 'fidget' && key === 'blank') return art.blank(name);
    if (name === 'meter') return art.meter(key);
    if (name === 'mark') {
      const [mark, level] = key.split(' ');
      return art.mark(mark as 'bubble' | 'sent' | 'bulb', Number(level) as Level);
    }
    const [pose, frame, dim] = key.split(' ');
    return art.pose(pose as PoseName, Number(frame), Number(dim) as Dim);
  };

  const shows = (name: Picture): string | undefined => glass?.pictures.get(name);
  const lit = (name: Picture): boolean => {
    const on = shows(name);
    return on !== undefined && on !== 'blank';
  };

  /** What the meter's picture should show now, or undefined when nothing needs writing. */
  function meterWanted(): string | undefined {
    if (held) return meterFrame ?? AT_REST;
    return lit('meter') ? 'blank' : undefined;
  }

  /** The texts to bring the glass to, with the hold applied: the network blank while a hold is on or the meter is still up. */
  function target(w: Want, overlay: boolean): Text[] {
    const g = glass!;
    const quiet = held || lit('meter');
    if (!overlay) return w.texts.map((t) => (t.id === ID.right && quiet ? { ...t, text: '' } : t));
    // A hold over a page that must change: the page waits for the release, and the hint row says what is heard.
    const on: Text[] = [...g.texts.entries()].map(([id, t]) => ({ id, x: 0, y: 0, w: 0, h: 0, ...t }));
    if (w.screen.dark === true) return on.map((t) => (t.id === ID.right ? { ...t, text: '' } : t));
    const heard = w.screen.words.full;
    const said = heard === '' ? 'Listening' : tail(measure, heard, HINT.cut);
    return on.map((t) => (t.id === ID.hint ? { ...t, text: said, level: 4 as Level } : t.id === ID.right ? { ...t, text: '' } : t));
  }

  type Job = { name: string; run: (due: number) => Promise<void> };

  function next(): Job | null {
    const w = want;
    if (w === null) return null;
    const dark = glass !== null && [...glass.texts.values()].every((t) => blank(t.text)) && ![...glass.pictures.values()].some((k) => k !== 'blank');
    const menu = JSON.stringify(w.menu);
    const pageDue = glass === null || glass.layout !== w.layout || (w.screen.dark === true && (!dark || glass.menu !== menu));
    if (pageDue && (glass === null || !held)) {
      return {
        name: 'page',
        run: async (due) => {
          if (held) notes.heldRedraw();
          const page = pageOf(w);
          glass = { layout: w.layout, menu, texts: new Map(page.texts.map((t) => [t.id, { name: t.name, text: t.text, level: t.level }])), pictures: new Map() };
          await writer.page(page, due);
        },
      };
    }
    const g = glass!;
    let texts = target(w, pageDue);
    const typing = w.screen.typing === true;
    const titleOn = g.texts.get(ID.title)?.text ?? '';
    const titleWanted = texts.find((t) => t.id === ID.title)?.text ?? '';
    // One pulse a title: while it runs the title's level is the step last written, so nothing else writes it.
    if (w.screen.pulse !== true) pulse = null;
    else if (pulse === null || pulse.title !== titleWanted) pulse = { title: titleWanted, k: 0 };
    const pulsing = pulse;
    if (pulsing !== null && pulsing.k > 0) texts = texts.map((t) => (t.id === ID.title ? { ...t, level: PULSE[pulsing.k - 1] } : t));
    const eye = new Set<number>((w.screen.eye ?? []).map((k) => ID[k]));
    if (w.screen.bars !== undefined) for (const id of [ID.under, ID.step, ID.more]) eye.add(id);
    const first = (t: Text) => t.id === ID.hint && (pageDue || w.screen.leaving === true);
    const leads: number[] = w.screen.lead !== undefined && w.screen.bars === undefined ? [ID.title, ID.words, ID.under] : [ID.title, ID.words];

    const text = (t: Text): Job => ({
      name: t.name,
      run: async (due) => {
        g.texts.set(t.id, { name: t.name, text: t.text, level: t.level });
        await writer.text(t.id, t.name, t.text, t.level, due);
      },
    });
    const pic = (name: Picture, key: string): Job => ({
      name,
      run: async (due) => {
        g.pictures.set(name, key);
        const box = name === 'fidget' ? FIDGET : name === 'mark' ? MARK : METER;
        await writer.picture(box.id, box.name, picture(name, key), due);
      },
    });

    // Every write that is due, ranked. The answer to the wearer goes first. When one card turns into the next, what the
    // old card said under its title is emptied first, from the bottom up, and an old mark with it when the new title
    // has no room for one; then the title, then the new card's status lines, then its words. Otherwise: the title, the
    // first letters of the words, the meter, the lines a card arrives with (the network, then the lines under the
    // words, top to bottom), the shapes it arrives with (its mark, then Fidget), more letters of words being typed,
    // a failed card's pulse, a change of mark, what only draws the eye, then Fidget's frames. While letters are still
    // to come, neither of the last two goes, and Fidget arrives only once a first row is typed. While the meter runs
    // under a held finger, Fidget does not move.
    const due: { rank: number; job: Job; name: string }[] = [];
    const wordsOn = g.texts.get(ID.words)?.text ?? '';
    const lettering = typing && !blank(wordsOn);
    if (!blank(titleOn) && !blank(titleWanted) && titleOn !== titleWanted) turn = titleWanted;
    else if (turn !== titleWanted) turn = null;
    const turning = turn !== null;
    let settling = false;   // a line of the turn is still to change
    const early = turning && !held && titleOn !== titleWanted;   // under a held finger, `Listening` answers first and the old lines follow it
    const wordsWanted = texts.find((t) => t.id === ID.words);
    const wordsDue = wordsWanted !== undefined && (blank(wordsOn) !== blank(wordsWanted.text) || (!blank(wordsOn) && wordsOn !== wordsWanted.text));
    texts.forEach((t, i) => {
      const on = g.texts.get(t.id);
      if (on === undefined) return;
      const changed = blank(on.text) !== blank(t.text) || (!blank(t.text) && on.text !== t.text);
      const relevel = !changed && !blank(t.text) && on.level !== t.level;
      if (!changed && !relevel) return;
      if (relevel && !first(t) && (eye.has(t.id) || (w.screen.leaving === true && t.id !== ID.hint))) {
        if (!typing) due.push({ rank: 300 + i, job: text(t), name: t.name });
        return;
      }
      const lead = leads.indexOf(t.id);
      const goesOn = !blank(on.text) && t.text.startsWith(on.text.trimEnd());   // more letters of what is already there
      const clears = t.id === ID.right && blank(t.text) && (held || lit('meter'));   // the network makes room for the meter
      const bar = w.screen.bars !== undefined && (t.id === ID.under || t.id === ID.step || t.id === ID.more);
      const below = BOTTOM_UP.indexOf(t.id);   // a line of the old card's that empties, the lowest first
      const status = AFTER_TITLE.indexOf(t.id);   // the new card's line on the title row and the lines under its words
      let rank: number;
      const empties = turning && changed && below >= 0 && blank(t.text) && !clears;
      const fills = turning && changed && status >= 0 && !blank(t.text) && !bar;
      if (empties || fills) settling = true;
      if (first(t)) rank = -1;
      else if (lead === 0) rank = 0;
      else if (empties) rank = (early ? -0.9 : 0.1) + below / 20;
      else if (fills) rank = 0.2 + status / 20;
      else if (lead > 0) rank = goesOn ? 50 : lead;
      else if (clears) rank = 2.5;
      else if (bar) rank = 2 + t.id / 10;
      else rank = t.id === ID.right ? 9 : 10 + i;
      due.push({ rank, job: text(t), name: t.name });
    });
    if (!settling && titleOn === titleWanted) turn = null;
    // The meter's first five dots and its black at the release answer the finger (the black before anything but words
    // already due); its moving frames give way to the shapes a card arrives with.
    const meterKey = meterWanted();
    if (meterKey !== undefined && meterKey !== shows('meter')) {
      const rank = meterKey === 'blank' ? (wordsDue ? 1.05 : -2) : lit('meter') ? 4.5 : 3;
      due.push({ rank, job: pic('meter', meterKey), name: 'meter' });
    }
    if (!pageDue) {
      // Shapes after the lines a card arrives with; under a held finger, before the meter's moving frames.
      const arrive = held ? 4 : 45;
      const markKey = w.mark ?? (lit('mark') ? 'blank' : undefined);
      if (markKey !== undefined && markKey !== shows('mark')) {
        // A title with no room for a mark never goes on under the old one.
        const rank = markKey === 'blank' ? (early ? -0.6 : 0.05) : lit('mark') ? 200 : arrive;
        due.push({ rank, job: pic('mark', markKey), name: 'mark' });
      }
      if (w.fidget !== null && w.fidget !== shows('fidget')) {
        if (!lit('fidget') && (!lettering || wordsOn.includes('\n'))) due.push({ rank: arrive + 0.1, job: pic('fidget', w.fidget), name: 'fidget' });
        else if (!typing && !held) due.push({ rank: 400, job: pic('fidget', w.fidget), name: 'fidget' });
      }
    }
    // The pulse starts once the card's lines are on the glass, and its steps then go one after another.
    if (pulsing !== null && pulsing.k < PULSE.length && titleOn === pulsing.title) {
      const t = texts.find((x) => x.id === ID.title)!;
      const level = PULSE[pulsing.k];
      due.push({
        rank: pulsing.k === 0 ? 150 : 5,
        name: 'title',
        job: {
          name: 'title',
          run: async (at) => {
            pulsing.k++;
            g.texts.set(t.id, { name: t.name, text: t.text, level });
            await writer.text(t.id, t.name, t.text, level, at);
          },
        },
      });
    }
    due.sort((a, b) => a.rank - b.rank);
    stamp(due.filter((x) => x.rank < 200).map((x) => x.name));
    return due[0]?.job ?? null;
  }

  /** Notes when each box first differed from the glass, so the lane's log can tell how long words waited. */
  function stamp(names: string[]): void {
    const t = now();
    for (const name of [...dueSince.keys()]) if (!names.includes(name)) dueSince.delete(name);
    for (const name of names) if (!dueSince.has(name)) dueSince.set(name, t);
  }

  async function pump(): Promise<void> {
    if (running) return;
    running = true;
    try {
      for (let job = next(); job !== null; job = next()) {
        const due = dueSince.get(job.name) ?? now();
        dueSince.delete(job.name);
        try {
          await job.run(due);
        } catch {
          glass = null;   // what the lens holds is unknown, so the next screen goes out whole
        }
      }
    } finally {
      running = false;
      const done = idle;
      idle = [];
      for (const resolve of done) resolve();
    }
  }

  /** Starts the lane once what is being said in this moment has been said: a hold and its card are one change, not two. */
  function kick(): Promise<void> {
    const settled = new Promise<void>((resolve) => idle.push(resolve));
    queueMicrotask(() => void pump());
    return settled;
  }

  return {
    show(screen) {
      const next = lay(screen, measure);
      const before = want;
      // A frame that was wanted, never reached the glass, and is no longer wanted was dropped for words.
      if (before !== null && glass !== null) {
        if (before.fidget !== null && before.fidget !== next.fidget && before.fidget !== shows('fidget') && before.layout === next.layout) notes.drop('fidget');
        const bars = (w: Want) => w.screen.bars?.join('') ?? '';
        const onGlass = [ID.under, ID.step, ID.more].map((id) => glass?.texts.get(id)?.level ?? 0).join('');
        if (bars(before) !== '' && bars(next) !== '' && bars(before) !== bars(next) && bars(before) !== onGlass) notes.drop('bars');
      }
      want = next;
      return kick();
    },
    reset() {
      glass = null;
    },
    hold(on) {
      held = on;
      void kick();
    },
    meter(frame) {
      if (held && meterFrame !== null && meterFrame !== frame && meterFrame !== shows('meter')) notes.drop('meter');
      meterFrame = frame;
      void kick();
    },
  };
}
