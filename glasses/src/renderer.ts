import { getTextWidth, measureTextWrap } from '@evenrealities/pretext';
import type { Clock } from './clock';
import type { LaneNotes, Writer } from './lane';
import type { TourLook } from './tour';
import type { Above, Art, Chat, Dim, Level, Line, Page, PoseName, Screen, TextBox } from './types';
import { YARD, type Yard, type YardFrame } from './yard';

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

/**
 * Where a text breaks into lines of `width`: only at a space, each line as long as it fits. A word wider than a line
 * stands alone. The lens font's own wrap also breaks after a comma or a hyphen, which cut '405,000' after '405,', so
 * what the words box shows carries these breaks itself, and the glass never wraps a line again.
 */
function breaks(measure: Measure, text: string, width: number): { at: number; gap: number }[] {
  const out: { at: number; gap: number }[] = [];
  let line = '';
  for (const m of text.matchAll(/(\s*)(\S+)/gu)) {
    const next = line === '' ? m[2] : `${line}${m[1]}${m[2]}`;
    if (line !== '' && m[1] !== '' && measure.width(next) > width) {
      out.push({ at: (m.index ?? 0) + m[1].length, gap: m[1].length });   // at: where the next line starts
      line = m[2];
    } else {
      line = next;
    }
  }
  return out;
}

/** The same measure, but lines break only where `breaks` breaks them. */
function spaced(measure: Measure): Measure {
  return {
    width: measure.width,
    lines(text, width) {
      if (text.trim() === '') return 0;
      let from = 0;
      let lines = 0;
      for (const b of [...breaks(measure, text, width), { at: text.length, gap: 0 }]) {
        lines += Math.max(1, measure.lines(text.slice(from, b.at - b.gap).trim(), width));
        from = b.at;
      }
      return lines;
    },
  };
}

/** How many characters of a text the words box shows before its cut: all of them when it fits its four lines. */
export function wordsShown(measure: Measure, text: string): number {
  const whole = fit(spaced(measure), text, WIDE.cut, WORDS_LINES);
  return whole === text ? text.length : whole.length - CUT.length;
}

/**
 * Words as the words box shows them, broken into lines where the whole text breaks, finished or still appearing,
 * so a word being typed never starts at the end of one line and jumps to the next when it no longer fits, and the
 * last letter never makes the text flow again. Once the shown text reaches the whole text's cut, the cut text is shown.
 */
function shownWords(measure: Measure, shown: string, full: string, width: number, maxLines: number): string {
  const wrapped = (text: string, along: string) => {
    let out = '';
    let from = 0;
    for (const b of breaks(measure, along, width)) {
      if (b.at > text.length) break;
      out += `${text.slice(from, b.at - b.gap)}\n`;
      from = b.at;
    }
    return out + text.slice(from);
  };
  const whole = fit(spaced(measure), full, width, maxLines);
  const body = whole === full ? full : whole.slice(0, -CUT.length);
  if (shown === full || shown.length >= body.length) return wrapped(whole, whole);
  if (!body.startsWith(shown)) {
    if (full.startsWith(shown)) return wrapped(whole, whole);
    const cut = fit(spaced(measure), shown, width, maxLines);
    return wrapped(cut, cut);
  }
  return wrapped(shown, whole);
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
// The box that takes the wearer's touches, one a page. After a swipe the glasses draw a short scroll mark at its right edge
// for about a quarter of a second, even when it is empty, so on a dark lens a swipe showed a lone line. The network's box,
// flush with the lens's right edge, takes them, and runs on this far past the edge, so the mark is drawn off the lens. Its
// label is pushed right within RIGHT.w and does not move.
const TOUCH_OVERHANG = 24;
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
const MARK_ROOM = '      ';   // six spaces: the room a title leaves for the mark
const UNKNOWN = '\u0000';    // what a box holds after a failed write: unlike any text, so it is written again
const LISTENING = 'Listening';
const GRACE = 150;         // how long his old words stay when a question comes over his own card with nothing heard yet
// How long a dark lens waits before its first write. The cards of one moment reach the app as separate frames (a catch,
// the message it answers, the draft's first words, within a few ms): the lane then starts from the last of them, so a page
// goes first and whole, and no title of the first goes out alone before it.
const SETTLE = 25;
const PULSE: Level[] = [3, 2, 1, 2, 3, 4];   // a failed card's title, once, one write a step
// The lines that come after a card's title and words: on a card from dark the network first, on a turn from one card to
// the next the line under the words first, since the old one stands there under the new words. On a turn, what of the
// old card's lines is still up goes before them all, the line under the words first and then the hint, whose gesture
// no longer holds.
const ARRIVING: number[] = [ID.right, ID.under, ID.step, ID.more, ID.hint];
const TURNING: number[] = [ID.under, ID.step, ID.more, ID.right, ID.hint];
const OLD_LINES: number[] = [ID.under, ID.hint, ID.step, ID.more];
const STACKED = new Set<number>([ID.under, ID.step, ID.more]);   // the lines that share their rows, each pushed down with empty rows

// A message view's cards, as in the chat look the owner chose: a 1 px border with 6 px corners and 4 px of padding,
// so a one-line card is 37 px tall; two spaces before every line give the room inside, the same on both sides.
const CARD = { border: 1, radius: 6, padding: 4, widest: 442, gap: 6, top: BODY, bottom: 212, most: 4 };
const CARD_INSET = CARD.border + CARD.padding;
const INDENT = '  ';
const TIME = { room: 27, slack: 6 };
// Their message above a draft that answers it: a card of the chat look under the title, two lines at most, the words 6 px
// under it. Their card gives way first: words that need all four rows leave it one line. The words and the lines under
// them then end where they end on any draft (the last row of words by y 198, the line under them by y 228), clear of Fidget.
const THEIRS = { id: 8, name: 'theirs', lines: 2, several: 3 };
// The reading for his voice: the words read so far, bright, in a box laid exactly over the words box and broken where its
// lines break, so each word read lights up in place with one text write. The lens draws a box's text over the boxes under it,
// as the stacked lines under the words already stand over one another.
const READ = { id: 9, name: 'read', level: 4 as Level };   // several: the most messages it shows, one line each
// The tour's speech box: lens text in a box of the cards' family, the calmer of the two beside a bright card, on top of all.
// gap: a line under the words that stands on the box's rows ends this far before the box's left edge.
const SAY = { id: 12, name: 'say', border: 6, rank: 3.9, gap: 8 };
const INK = 22;   // the lens font's ink, descenders included, stands in a row's first 22 px: a row from y 120 inks down to y 142
type Place = { x: number; y: number; w: number; h: number };   // the time line under the source card takes one line before the next card's gap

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

/** Whether a box showing `on` must be written to show `want`: an empty box is empty whatever blanks it holds. */
const differsText = (on: string, want: string): boolean => blank(on) !== blank(want) || (!blank(want) && on !== want);

/** The row a stacked line stands on, or -1 when it is empty. */
const rowOf = (text: string): number => (blank(text) ? -1 : (text.match(/\n/gu) ?? []).length);

type Text = Omit<TextBox, 'z'>;

/** What the stage wants on the lens, laid out. */
interface Want {
  layout: string;            // 'shared', or the chat look's boxes, and in the tour where its box stands: when it changes, a page is needed
  texts: Text[];             // in the order the eye reads them, which is also their stacking
  menu: Page['menu'];
  fidget: string | null;     // what Fidget's picture shows, as `${pose} ${frame} ${dim}`, or in the tour his yard, as `yard ${frame}`
  yard: YardFrame | null;    // in the tour: the frame of his yard
  tour: boolean;
  emptied: boolean;          // in the tour, a dark card: its lines empty on the page that stays
  mark: string | null;       // what the mark shows, as `${mark} ${level}`
  screen: Screen;
}

/**
 * The shared page: dark, home, every catch, draft, sent card and answer, each as text in the same boxes. `clear`: where
 * the tour's speech box stands; a line under the words whose ink meets its rows is cut to end before it.
 */
function layShared(screen: Screen, measure: Measure, clear?: Place): Text[] {
  const one = (text: string, width: number) => fit(measure, text, width, 1);
  const box = (id: number, name: string, y: number, h: number, w: number, text: string, level: Level): Text => ({ id, name, x: EDGE, y, w, h, text, level });
  const title: Text = box(ID.title, 'title', TITLE.y, TITLE.h, TITLE.w, one(screen.title.text, TITLE.cut), screen.title.level);
  const right: Text = { id: ID.right, name: 'right', x: RIGHT.x, y: RIGHT.y, w: RIGHT.w + TOUCH_OVERHANG, h: RIGHT.h, text: pushedRight(measure, screen.right.text), level: screen.right.level, capture: true };
  /** The width a line may take on the row from y. */
  const roomAt = (y: number): number =>
    clear !== undefined && y < clear.y + clear.h && y + INK > clear.y ? Math.min(WIDE.cut, clear.x - SAY.gap - EDGE) : WIDE.cut;
  const cut = (l: Line, width: number): string => {
    const room = Math.min(l.room ?? WIDE.cut, width);
    if (l.or !== undefined && measure.width(l.text) > room) return cut({ ...l, text: l.or, or: undefined }, width);
    if (l.keep === undefined) return one(l.text, room);
    const corner = l.text.slice(0, l.keep);
    return corner + tail(measure, l.text.slice(l.keep), room - measure.width(corner));
  };
  const line = (id: number, name: string, row: number, l: Line, y = LINES.y): Text =>
    box(id, name, y, LINES.h, WIDE.w, l.text === '' ? '' : rows(row) + cut(l, roomAt(y + LINE * row)), l.level);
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
  const rowsOf = (most: number) => Math.max(1, spaced(measure).lines(fit(spaced(measure), screen.words.full, WIDE.cut, most), WIDE.cut));
  if (screen.above !== undefined) {
    // A draft that answers a message: their card on top, and the shared page's lines one card lower. Its third line, for
    // the home card's bars, is left out, so the page keeps to eight text boxes with the tour's box on it.
    const theirs = theirsBox(screen.above, rowsOf(WORDS_LINES), measure);
    const most = WORDS_LINES - (theirs.text.split('\n').length - 1);
    const top = BODY + theirs.h + CARD.gap;
    const lines = rowsOf(most);
    const below = (id: number, name: string, row: number, l: Line): Text => ({ ...line(id, name, row, l, top + LINES.y - BODY), h: LINE * (most + 2) + 3 });
    // A new message's time stands in the words' row while there are no words, lined up with the card's text, as under a chat card.
    const stamp = screen.words.full === '' && screen.stamp !== undefined && screen.stamp.text !== '' ? screen.stamp : null;
    const indent = ' '.repeat(Math.round((CARD_INSET + measure.width(INDENT)) / Math.max(1, measure.width(' '))));
    const words = stamp === null
      ? wordsBox(shownWords(measure, screen.words.text, screen.words.full, WIDE.cut, most), screen.words.level)
      : wordsBox(indent + one(stamp.text, WIDE.cut - measure.width(indent)), stamp.level);
    return [
      title,
      right,
      theirs,
      { ...words, y: top, h: LINE * most + 3 },
      below(ID.under, 'under', lines, screen.under),
      below(ID.step, 'step', lines + 1, screen.step),
      hint,
    ];
  }
  const lines = rowsOf(WORDS_LINES);
  if (screen.read !== undefined) {
    // Only what the words box shows can be lit: none of it before the words come on.
    const full = screen.words.full;
    const lit = full.slice(0, Math.min(screen.read, screen.words.text.length));
    return [
      title,
      right,
      wordsBox(shownWords(measure, screen.words.text, full, WIDE.cut, WORDS_LINES), screen.words.level),
      { ...wordsBox(lit === '' ? '' : shownWords(measure, lit, full, WIDE.cut, WORDS_LINES), READ.level), id: READ.id, name: READ.name },
      line(ID.under, 'under', lines, screen.under),
      line(ID.step, 'step', lines + 1, screen.step),
      hint,
    ];
  }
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

/**
 * Their messages as a dim card under the title. One message: two lines (three on a new message's card), or fewer when the
 * words under it need the rows. Several: one line each, cut with …, the newest three at most, oldest first. The card and the
 * words share the five rows under the title, and the card gives way first, so the words are never cut.
 */
function theirsBox(above: Above, wordsRows: number, measure: Measure): Text {
  const free = Math.max(1, WORDS_LINES + 1 - wordsRows);
  const all = [...(above.more ?? []), above.text];
  const lines = all.length > 1
    ? all.slice(-Math.min(all.length, THEIRS.several, free)).map((text) => cardLines(measure, text, 1)[0])
    : cardLines(measure, above.text, Math.min(above.most ?? THEIRS.lines, free));
  const room = CARD_INSET + measure.width(INDENT);
  return {
    id: THEIRS.id, name: THEIRS.name, x: EDGE, y: BODY,
    w: Math.ceil(Math.max(...lines.map((l) => measure.width(l)))) + 2 * room, h: LINE * lines.length + 2 * CARD_INSET,
    text: lines.map((l) => INDENT + l).join('\n'), level: above.level,
    border: { width: CARD.border, color: above.border, radius: CARD.radius, padding: CARD.padding },
  };
}

/** The chat look: the title, the network, words above the cards when there are any, the cards, their time and the hint. */
function layChatLook(screen: Screen, chat: Chat, measure: Measure): Text[] {
  const texts: Text[] = [
    { id: ID.title, name: 'title', x: EDGE, y: TITLE.y, w: TITLE.w, h: TITLE.h, text: fit(measure, screen.title.text, TITLE.cut, 1), level: screen.title.level },
  ];
  texts.push({ id: ID.right, name: 'right', x: RIGHT.x, y: RIGHT.y, w: RIGHT.w + TOUCH_OVERHANG, h: RIGHT.h, text: pushedRight(measure, screen.right.text), level: screen.right.level, capture: true });
  let top = CARD.top;
  if (screen.words.full !== '') {
    const above = Math.max(1, spaced(measure).lines(fit(spaced(measure), screen.words.full, WIDE.cut, ABOVE_CARDS_LINES), WIDE.cut));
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

/** The tour's look over a screen: its box last, so it stands on top; and in the tour, a dark card is a page whose lines are empty. */
function lay(given: Screen, measure: Measure, look: TourLook | null, places: Record<'stage' | 'corner', Place> | undefined): Want {
  const screen: Screen = look === null || given.dark !== true ? given : (({ dark: _dark, ...rest }) => rest)(given);
  const box = look?.box ?? null;
  const at = box !== null && places !== undefined ? places[box.place] : undefined;
  const texts = screen.chat === undefined ? layShared(screen, measure, at) : layChatLook(screen, screen.chat, measure);
  if (box !== null && at !== undefined) {
    texts.push({
      id: SAY.id, name: SAY.name, ...at, text: box.lines.map((l) => INDENT + l).join('\n'), level: box.level,
      border: { width: CARD.border, color: SAY.border, radius: CARD.radius, padding: CARD.padding },
    });
  }
  const boxes = JSON.stringify([...texts].sort((a, b) => a.id - b.id).map(({ id, x, y, w, h, border }) => [id, x, y, w, h, border ?? null]));
  // The shared page keeps one layout whatever its lines say; a page with other boxes (their message, the tour's box, the reading's
  // bright words) is a layout of its own, so going to it or from it writes a page with exactly its boxes.
  const plain = screen.chat === undefined && screen.above === undefined && box === null && screen.read === undefined;
  const layout = (plain ? 'shared' : boxes) + (look === null ? '' : ' tour');
  const { fidget } = screen;
  const mark = screen.title.mark;
  const yardKey = (f: YardFrame | null) => (f === null ? 'yard empty' : `yard ${f.who} ${f.frame} ${f.dim} ${f.x} ${f.feet} ${f.faces}`);
  return {
    layout,
    texts,
    menu: screen.menu,
    fidget: look !== null ? yardKey(look.yard) : fidget ? `${fidget.pose} ${fidget.frame} ${fidget.dim}` : null,
    yard: look?.yard ?? null,
    tour: look !== null,
    emptied: look !== null && given.dark === true,
    mark: mark ? `${mark} ${screen.title.markLevel}` : null,
    screen,
  };
}

/** A whole page of the wanted boxes: pictures lowest, then the texts in the order the eye reads them. In the tour his yard takes Fidget's place. */
function pageOf(want: Want): Page {
  const pictures = [want.tour ? YARD : FIDGET, MARK, METER].map(({ id, name, x, y, w, h }, z) => ({ id, name, x, y, w, h, z }));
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

/** The page's own time and timers, for a renderer given no clock. */
const PAGE_CLOCK: Pick<Clock, 'now' | 'after'> = {
  now: () => Date.now(),
  after(ms, fn) {
    const timer = setTimeout(fn, ms);
    return () => clearTimeout(timer);
  },
};

/** How many pages the glasses may refuse in a row before the renderer waits for the next card. */
const PAGE_TRIES = 3;

/**
 * The renderer as a lane scheduler: it keeps what the glass shows and what the stage wants, and after each write
 * sends the single most important difference, so a newer screen never waits for an older one to finish.
 * The order: a page when the boxes must change (never under a held finger); then the answer to the wearer; then the
 * title and its words; then the lines under them; then the shapes a card arrives with (the meter, the mark, Fidget's
 * new pose); then more typed letters; then changes of level that only draw the eye; then Fidget's frames, which wait
 * while letters are to come.
 */
export function createRenderer(
  writer: Writer,
  art: Art,
  measure: Measure,
  // freeze: told when a write that is not a letter goes out while letters are being typed, and when it has landed, so the
  // letters' clock stops for it and the letters go on at their pace instead of jumping
  // landed: told after each write has landed, so whoever waits for the glass to show a card can look again
  // yard and boxes: the tour's yard pictures and its speech box's two places
  // clock: the renderer's time, and what a dark lens's wait before its first write runs on: the app's clock, so a poke
  // after a stall wakes the wait; the page's own clock when left out
  opts: { notes?: LaneNotes; clock?: Pick<Clock, 'now' | 'after'>; freeze?: (on: boolean) => void; landed?: () => void; yard?: Pick<Yard, 'ready' | 'png'>; boxes?: Record<'stage' | 'corner', Place> } = {},
): { show(screen: Screen): Promise<void>; reset(): void; hold(on: boolean): void; meter(frame: string | null): void; caughtUp(): boolean; tour(look: TourLook | null): void } {
  const notes = opts.notes ?? NO_NOTES;
  const clock = opts.clock ?? PAGE_CLOCK;
  const now = clock.now;
  let glass: Glass | null = null;
  let want: Want | null = null;
  let held = false;
  let meterFrame: string | null = null;
  let running = false;
  let flying: 'text' | 'picture' | null = null;   // the kind of write that is out and has not landed yet
  let paged = false;   // a page has gone out: from then on none goes under a held finger
  let doubt = false;   // a write failed, so a page goes out once no finger is held
  let refused = 0;     // pages the glasses refused in a row: after three, the next card tries again, so a failing page never loops
  let idle: (() => void)[] = [];
  let pulse: { title: string; k: number } | null = null;   // the title a pulse belongs to, and how many of its steps went out
  let turn: string | null = null;   // the title of a card that is turning into the next, until its words and lines have landed too
  let gaining: string | null = null;   // a title that is the same name with room made for a mark: the mark completes it
  let stale = new Set<number>();     // the words and stacked lines a new title went on over, until each has changed
  const dueSince = new Map<string, number>();
  let lastTyped = false;
  let poseStale = false;   // Fidget still wears the pose of the card before this turn: his first new pose may go early   // the write that went last was letters of the words being typed
  let grace: { since: number; cancel: () => void } | null = null;   // his old words, still up for a moment over a question with nothing heard yet
  let look: TourLook | null = null;   // the tour's box and yard, over whatever the stage wants
  let burst = false;   // a dark lens waits out the rest of a burst of cards before the lane starts
  let dueFrom: number | null = null;   // when that wait began: the writes due once it is over fell due then

  const picture = async (name: Picture, key: string, stands: YardFrame | null): Promise<Uint8Array> => {
    if (name === 'fidget' && key.startsWith('yard ')) {
      const yard = opts.yard;
      if (yard === undefined) throw new Error('fidget:renderer no yard');
      return yard.ready(stands) ?? yard.png(stands);   // prewarmed while the splash plays, so it is ready
    }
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
  /** Whether the glass is known to show nothing: every box empty and every picture blank. */
  const dark = (): boolean =>
    glass !== null && [...glass.texts.values()].every((t) => blank(t.text)) && ![...glass.pictures.values()].some((k) => k !== 'blank');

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

  type Job = { name: string; run: (due: number) => Promise<void>; typed?: boolean; stalls?: boolean; picture?: boolean };

  function next(): Job | null {
    const w = want;
    if (w === null) return null;
    const menu = JSON.stringify(w.menu);
    const pageDue = glass === null || glass.layout !== w.layout || (w.screen.dark === true && (!dark() || glass.menu !== menu));
    // Under a held finger only the very first page goes: a page there can make the glasses report a release that did
    // not happen. After a failed write the boxes are written again one by one, and a lens with no known page waits for the release.
    if ((pageDue || doubt) && refused >= PAGE_TRIES) return null;
    if ((pageDue || doubt) && (!paged || !held)) {
      return {
        name: 'page',
        run: async (due) => {
          if (held) notes.heldRedraw();
          const page = pageOf(w);
          glass = { layout: w.layout, menu, texts: new Map(page.texts.map((t) => [t.id, { name: t.name, text: t.text, level: t.level }])), pictures: new Map() };
          stale = new Set();
          paged = true;
          doubt = false;
          await writer.page(page, due);
        },
      };
    }
    if (glass === null) return null;
    const g = glass;
    const titleOn = g.texts.get(ID.title)?.text ?? '';
    const shared = w.screen.chat === undefined;
    // `Listening` after a title that had a mark keeps its room, so it goes first without standing over the old mark, the
    // mark waits for the lines, and the kind the catch turns into writes its mark once, straight from the old one.
    const roomy = shared && !pageDue && w.screen.title.mark === null && w.screen.title.text === LISTENING && titleOn.startsWith(MARK_ROOM) && !blank(titleOn);
    let texts = target(w, pageDue).map((t) => (roomy && t.id === ID.title ? { ...t, text: MARK_ROOM + LISTENING } : t));
    const typing = w.screen.typing === true;
    const titleWanted = texts.find((t) => t.id === ID.title)?.text ?? '';
    // One pulse a title: while it runs the title's level is the step last written, so nothing else writes it.
    if (w.screen.pulse !== true) pulse = null;
    else if (pulse === null || pulse.title !== titleWanted) pulse = { title: titleWanted, k: 0 };
    const pulsing = pulse;
    if (pulsing !== null && pulsing.k > 0) texts = texts.map((t) => (t.id === ID.title ? { ...t, level: PULSE[pulsing.k - 1] } : t));
    const eye = new Set<number>((w.screen.eye ?? []).map((k) => ID[k]));
    const bars = w.screen.bars !== undefined;
    if (bars) for (const id of STACKED) eye.add(id);
    const leaving = w.screen.leaving === true;
    const first = (t: Text) => t.id === ID.hint && (pageDue || leaving);
    const home = w.screen.lead !== undefined;
    const typedId = home ? ID.under : ID.words;   // the box what Fidget writes is typed into
    const leads: number[] = home && !bars ? [ID.title, ID.words, ID.under] : [ID.title, ID.words];
    const differs = differsText;

    const text = (t: Text): Job => ({
      name: t.name,
      typed: typing && t.id === typedId,
      stalls: typing && t.id !== typedId,
      run: async (due) => {
        const retitled = t.id === ID.title && differs(g.texts.get(t.id)?.text ?? '', t.text);
        g.texts.set(t.id, { name: t.name, text: t.text, level: t.level });
        stale.delete(t.id);
        if (retitled) stale = new Set(texts.filter((x) => (x.id === ID.words || x.id === ID.hint || STACKED.has(x.id)) && differs(g.texts.get(x.id)?.text ?? '', x.text)).map((x) => x.id));
        await writer.text(t.id, t.name, t.text, t.level, due);
      },
    });
    const pic = (name: Picture, key: string): Job => ({
      name,
      picture: true,
      stalls: typing,
      run: async (due) => {
        g.pictures.set(name, key);
        if (name === 'fidget') poseStale = false;
        const box = name === 'fidget' ? (key.startsWith('yard ') ? YARD : FIDGET) : name === 'mark' ? MARK : METER;
        await writer.picture(box.id, box.name, await picture(name, key, w.yard), due);
      },
    });

    // Every write that is due, ranked. The answer to the wearer goes first. A card's title, then its words in place of
    // whatever words stood there (on a turn from one card to the next, whether they empty or change, so the old words
    // never outlive the new title by more than one write; typed words with their first letters), with an old mark put out
    // before a title that has no room for it. On a turn, the old card's under, hint, step and more lines go next (a hint
    // names a gesture that no longer holds), and words that only change their level after them. Then the card's mark,
    // then Fidget's first new pose of the turn when it replaces the old card's, then the lines on empty rows (any old line that stands on
    // the row a new line takes before that new line), the network and the hint; then the meter's moving frames and
    // Fidget's arriving pose on a card from dark (before the first letter, or once the last has landed). Letters being
    // typed take every other write, so at most one other write stands between two of theirs; then a failed card's pulse,
    // what only draws the eye, and last Fidget's frames, which wait while letters are still to come. On the same title,
    // new words that replace the old ones go after the lines that empty. While the meter runs under a held finger,
    // Fidget does not move.
    const due: { rank: number; job: Job; name: string }[] = [];
    const typedOn = g.texts.get(typedId)?.text ?? '';
    const lettering = typing && !blank(typedOn);
    if (!blank(titleOn) && !blank(titleWanted) && titleOn !== titleWanted) {
      if (turn === null) poseStale = true;   // a turn begins: a second title before it settles is part of it
      turn = titleWanted;
    } else if (turn !== titleWanted) turn = null;
    const turning = turn !== null;
    if (!blank(titleOn) && titleWanted === MARK_ROOM + titleOn) gaining = titleWanted;
    else if (titleWanted !== gaining) gaining = null;
    const order = turning ? TURNING : ARRIVING;
    let settling = false;   // the words or a line of the turn are still to change
    const wordsOn = g.texts.get(ID.words)?.text ?? '';
    const wordsWanted = texts.find((t) => t.id === ID.words);
    const wordsDue = wordsWanted !== undefined && differs(wordsOn, wordsWanted.text);
    const replacing = shared && !turning && !home && wordsDue && !blank(wordsOn) && !wordsWanted.text.startsWith(wordsOn.trimEnd());
    // A question over his own card with nothing heard yet: his words stay a moment, so the heard line replaces them in one write.
    const graceDue = shared && !home && !held && !turning && w.screen.dark !== true && !w.emptied && titleOn === titleWanted
      && wordsWanted !== undefined && blank(wordsWanted.text) && !blank(wordsOn);
    if (!graceDue) {
      grace?.cancel();
      grace = null;
    } else if (grace === null) {
      const timer = setTimeout(() => void kick(), GRACE + 1);
      grace = { since: now(), cancel: () => clearTimeout(timer) };
    }
    const waiting = grace !== null && now() - grace.since < GRACE;
    const stacked: { id: number; rank: number; to: number; from: number; changed: boolean }[] = [];
    texts.forEach((t, i) => {
      const on = g.texts.get(t.id);
      if (on === undefined) return;
      const changed = differs(on.text, t.text);
      const relevel = !changed && !blank(t.text) && on.level !== t.level;
      if (!changed && !relevel) return;
      if (t.id === ID.words && waiting) return;
      // A change of level alone that only draws the eye: a light-up step, a flash and its step down, a leaving dim.
      if (relevel && !first(t) && (eye.has(t.id) || t.id === ID.right || (leaving && t.id !== ID.hint))) {
        if (!typing) due.push({ rank: 300 + i, job: text(t), name: t.name });
        return;
      }
      const lead = leads.indexOf(t.id);
      const goesOn = changed && typing && !blank(on.text) && t.text.startsWith(on.text.trimEnd());   // more letters of what is being typed
      const line = shared ? order.indexOf(t.id) : -1;
      // What an earlier title left of the old card goes before a second new title: one turn ends before the next begins.
      const left = changed && stale.has(t.id) && !blank(titleOn) && titleOn !== titleWanted;
      const old = turning && changed && OLD_LINES.includes(t.id) && !blank(on.text);   // a line of the old card, still on the glass
      let rank: number;
      if (t.id === SAY.id) rank = SAY.rank;   // what he says goes before any frame of his
      else if (w.emptied && t.id === ID.words && changed) rank = -0.4;   // a card the tour takes apart loses its words first: no line of it stands alone
      else if (first(t)) rank = -1;
      else if (left) rank = t.id === ID.words ? -0.3 : -0.2 + Math.max(0, OLD_LINES.indexOf(t.id)) / 20;
      else if (lead === 0) rank = 0;
      else if (lead > 0) rank = goesOn ? (lastTyped ? 50 : 1.1) : !changed && turning ? 1.45 : 1 + (lead - 1) / 10;
      else if (old) rank = 1.2 + OLD_LINES.indexOf(t.id) / 20;
      else if (line >= 0) rank = (replacing && blank(t.text) && STACKED.has(t.id) ? 0.5 : 2) + line / 20;
      else rank = 10 + i;
      if (turning && (lead > 0 || line >= 0) && !goesOn) settling = true;
      if (shared && STACKED.has(t.id)) stacked.push({ id: t.id, rank, to: rowOf(t.text), from: rowOf(on.text), changed });
      due.push({ rank, job: text(t), name: t.name });
    });
    // A stacked line never goes on over another that still stands on its row: that one changes first.
    for (const a of stacked) {
      if (a.to < 0) continue;
      for (const b of stacked) {
        if (b.id === a.id || !b.changed || b.from !== a.to || b.rank < a.rank) continue;
        const d = due.find((x) => x.name === g.texts.get(b.id)?.name);
        if (d !== undefined) d.rank = a.rank - 0.001;
      }
    }
    if (!settling && titleOn === titleWanted) turn = null;
    // The meter's first five dots and its black at the release answer the finger; the black waits only for words the
    // wearer said that are due, and goes before letters Fidget types. Its moving frames give way to the shapes a card arrives with.
    const meterKey = meterWanted();
    if (meterKey !== undefined && meterKey !== shows('meter')) {
      const rank = meterKey === 'blank' ? (wordsDue && w.screen.words.pace === 0 ? 1.05 : -2) : lit('meter') ? 4.5 : 3;
      due.push({ rank, job: pic('meter', meterKey), name: 'meter' });
    }
    if (!pageDue) {
      // A title with no room for the old mark never goes on over it: the mark goes out first, and the title and its
      // words follow. Under a held finger `Listening` answers first, and the mark goes after its words and the line under them.
      const markKey = w.mark ?? (lit('mark') ? 'blank' : undefined);
      // A title that keeps the mark's room lets the old mark wait for its lines. A new mark goes right after the title,
      // its words and what of the old card is still up.
      if (markKey !== undefined && markKey !== shows('mark')) {
        // A card that keeps its words and only gains its mark (a whisper kept with a tap): the mark lands in the room the
        // title made right after it, before the old lines go, so the room and the mark come together.
        const completes = gaining !== null && titleOn === gaining;
        const rank = markKey !== 'blank' ? (completes ? 1.15 : 1.5) : held ? 2.01 : titleWanted.startsWith(MARK_ROOM) ? 4 : -0.5;
        due.push({ rank, job: pic('mark', markKey), name: 'mark' });
      }
      if (w.fidget !== null && w.fidget !== shows('fidget')) {
        // A new pose is an arrival: before the first letter when the lane is free for it, else once the last letter has
        // landed, so the typing never stops for it. Under a held finger only his first arrival goes, and his frames wait
        // while letters are to come.
        const poseOn = shows('fidget')?.split(' ')[0];
        const arriving = !lit('fidget') || (!held && poseOn !== w.fidget.split(' ')[0]);
        if (arriving && !lettering) due.push({ rank: turning && poseStale && lit('fidget') ? 1.6 : 4.1, job: pic('fidget', w.fidget), name: 'fidget' });
        else if (!arriving && !typing && !held) due.push({ rank: 400, job: pic('fidget', w.fidget), name: 'fidget' });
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

  /**
   * A write that failed: what the lens holds is no longer known. After a failed page nothing of it is; after another
   * write the page stands, but every box and picture is written again, one by one under a held finger, as a new page
   * once the finger is up.
   */
  function lost(job: Job): void {
    if (job.name === 'page' || glass === null) {
      if (job.name === 'page') refused++;
      glass = null;
      return;
    }
    for (const [id, t] of glass.texts) glass.texts.set(id, { ...t, text: UNKNOWN });
    glass.pictures.clear();
    doubt = true;
  }

  /** Notes when each box first differed from the glass, so the lane's log can tell how long words waited. */
  function stamp(names: string[]): void {
    const t = dueFrom ?? now();
    for (const name of [...dueSince.keys()]) if (!names.includes(name)) dueSince.delete(name);
    for (const name of names) if (!dueSince.has(name)) dueSince.set(name, t);
  }

  async function pump(): Promise<void> {
    if (running) return;
    running = true;
    try {
      for (let job = next(); job !== null; job = next()) {
        const due = dueSince.get(job.name) ?? dueFrom ?? now();
        dueSince.delete(job.name);
        dueFrom = null;
        if (job.stalls === true) opts.freeze?.(true);
        flying = job.picture === true ? 'picture' : 'text';
        try {
          await job.run(due);
          if (job.name === 'page') refused = 0;
        } catch {
          lost(job);
        } finally {
          flying = null;
          if (job.stalls === true) opts.freeze?.(false);
        }
        lastTyped = job.typed === true;
        opts.landed?.();
      }
    } finally {
      dueFrom = null;
      running = false;
      const done = idle;
      idle = [];
      for (const resolve of done) resolve();
    }
  }

  /**
   * Starts the lane once what is being said in this moment has been said: a hold and its card are one change, not two.
   * A dark lens with nothing on its way there waits SETTLE ms of the clock first, for the rest of a burst of cards.
   */
  function kick(): Promise<void> {
    const settled = new Promise<void>((resolve) => idle.push(resolve));
    if (burst) return settled;
    if (!running && dark()) {
      burst = true;
      const since = now();
      clock.after(SETTLE, () => {
        burst = false;
        dueFrom = since;
        void pump();
      });
      return settled;
    }
    queueMicrotask(() => void pump());
    return settled;
  }

  return {
    show(screen) {
      refused = 0;
      const next = lay(screen, measure, look, opts.boxes);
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
    tour(next) {
      look = next;
      const w = want;
      if (w === null) return;
      if (w.fidget !== null && glass !== null && w.fidget !== shows('fidget') && w.layout === lay(w.screen, measure, next, opts.boxes).layout && next !== null) notes.drop('fidget');
      want = lay(w.screen, measure, next, opts.boxes);
      void kick();
    },
    caughtUp() {
      // Every word the stage wants is on the glass and no text or page is still on its way there. Levels, pictures
      // and the network blanked under a held finger do not count: they are not what the wearer reads.
      const w = want;
      const g = glass;
      if (w === null || g === null || flying === 'text' || g.layout !== w.layout) return false;
      return target(w, false).every((t) => !differsText(g.texts.get(t.id)?.text ?? '', t.text));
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
