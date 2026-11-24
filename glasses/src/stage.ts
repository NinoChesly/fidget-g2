// The stage: turns each card into screens over time, as the approved demo moved.
// Lights come on in three steps, what the wearer said shows as it is heard, what other people wrote
// arrives word by word at reading pace, what Fidget writes is typed letter by letter, the lines under them follow,
// Fidget plays his frames, and the lens fades out in three steps. Every moment is computed
// from the clock; a timer only wakes the stage, so a stalled one catches up on the next wake.

import type { Clock } from './clock';
import type { Card, Chat, Dim, Level, Line, Motion, PoseName, Screen } from './types';

const LIGHT_STEP_2 = 90;            // title and mark at 2, the right label on, Fidget at dim 1
const LIGHT_STEP_3 = 190;           // title and mark at their own levels, Fidget at dim 0
const LIGHT_TO_WORDS = 430;         // the card's own motion and its first word (a card with no pace shows its words with the third step)
const CUT_TO_WORDS = 140;           // a card that cuts in stands this long before its first word (a typed one shows its first letter at once, one with no pace is whole)
const AFTER_COMMA = 130;
const AFTER_STOP = 260;             // after '.', '?' or '!'
const LONG_WORD = 40;               // a word over 8 letters
const LONG_LETTERS = 8;
const LETTER_AFTER_COMMA = 70;      // what Fidget types: after a comma
const LETTER_AFTER_STOP = 140;      // and after '.', '?' or '!'
const UNDER_AFTER_WORDS = 260;
const HINT_AFTER_UNDER = 340;
const FADE_STEP = 90;
const FADE_STEPS = 3;

type Named = 'title' | 'right' | 'under' | 'step';
const NAMED: Named[] = ['title', 'right', 'under', 'step'];

interface Reveal {
  full: string;
  by: 'word' | 'letter';
  units: string[];           // the words, or the letters (a space is a letter too)
  ends: number[];            // where each unit ends in `full`, so revealed text keeps its own spacing
  pace: number;
  shown: number;             // units shown so far
  lastAt: number | null;     // when the last of them came
  nextAt: number;            // when the next one comes (or the reveal ends, for an empty text)
  doneAt: number | null;     // when every word was shown
}

/** The units of a text that begin within its first `limit` characters: what the lens can show. Once they are all out, the whole text is. */
function reveal(words: Screen['words'], at: number, limit = words.full.length): Reveal {
  const units: string[] = [];
  const ends: number[] = [];
  for (const m of words.full.matchAll(words.by === 'letter' ? /[\s\S]/gu : /\S+/g)) {
    if ((m.index ?? 0) >= limit) break;
    units.push(m[0]);
    ends.push((m.index ?? 0) + m[0].length);
  }
  return { full: words.full, by: words.by, units, ends, pace: words.pace, shown: 0, lastAt: null, nextAt: at, doneAt: null };
}

/** The text of the first `count` units. A typed line does not draw a space on its own: it comes with the letter after it. */
function upTo(r: Reveal, count: number): string {
  if (count >= r.units.length) return r.full;
  if (count === 0) return '';
  const text = r.full.slice(0, r.ends[count - 1]);
  return r.by === 'letter' ? text.trimEnd() : text;
}

const revealed = (r: Reveal): string => upTo(r, r.shown);

/** The pause a word earns by how it ends: after a comma, or after '.', '?' or '!'. */
function pauseAfter(word: string, comma: number, stop: number): number {
  const end = word.replace(/["'’”)\]]+$/u, '').slice(-1);
  if (end === ',') return comma;
  if (end === '.' || end === '?' || end === '!') return stop;
  return 0;
}

/** How long unit i stays before the next one comes. */
function unitMs(r: Reveal, i: number): number {
  if (r.pace === 0) return 0;
  if (r.by === 'word') {
    const word = r.units[i];
    const long = (word.match(/\p{L}/gu) ?? []).length > LONG_LETTERS ? LONG_WORD : 0;
    return r.pace + pauseAfter(word, AFTER_COMMA, AFTER_STOP) + long;
  }
  // A letter pauses only where its word ends, so '16.42' runs on and '16.42,' waits.
  const next = r.full.charAt(r.ends[i]);
  if (next !== '' && !/\s/u.test(next)) return r.pace;
  const word = r.full.slice(0, r.ends[i]).split(/\s/u).pop() ?? '';
  return r.pace + pauseAfter(word, LETTER_AFTER_COMMA, LETTER_AFTER_STOP);
}

/** One step down to dark: above 2 a line drops to its level minus 2, 3, then 4; at 2 or under it loses one a step. */
function stepDown(level: Level, step: number): Level {
  return Math.max(0, level > 2 ? level - 1 - step : level - step) as Level;
}

/** A message view with each card's words and its time line at a new level. Borders stay as they are: they cannot change without a new page. */
function chatAt(chat: Chat | undefined, level: (l: Level) => Level): { chat?: Chat } {
  if (chat === undefined) return {};
  return { chat: { ...chat, cards: chat.cards.map((c) => ({ ...c, level: level(c.level) })), time: { ...chat.time, level: level(chat.time.level) } } };
}

function sameMotion(a: Motion | null, b: Motion | null): boolean {
  if (a === null || b === null) return a === b;
  return a.pose === b.pose && a.ms === b.ms && a.loop === b.loop && a.arrive === b.arrive
    && a.frames.length === b.frames.length && a.frames.every((f, i) => f === b.frames[i]);
}

export function createStage(deps: {
  show: (s: Screen) => void;
  clock: Clock;
  screen: (card: Card) => Screen;
  motion: (card: Card) => Motion | null;
  frames: (pose: PoseName) => number;
  visible?: (full: string) => number;      // how many characters of a text the lens shows before its cut; all of them when left out
  settle?: () => void;                     // told once, the moment a card has settled
}): { set(card: Card): void; card(): Card; settled(): boolean; redraw(): void } {
  const { clock } = deps;
  const limit = (words: Screen['words']): number => deps.visible?.(words.full) ?? words.full.length;

  let card: Card = { k: 'dark' };
  let base: Screen | null = null;           // screen(card), as it came
  let phase: 'dark' | 'lit' | 'fade' = 'dark';
  let last: Screen | null = null;           // the screen shown last
  let cancelWake: (() => void) | null = null;

  // A lit card.
  let lightFrom: number | null = null;      // when its lights began to come on; null for a card that cut in
  let words = reveal({ text: '', level: 0, full: '', pace: 0, by: 'word' }, 0);
  let wordsAt = 0;                          // when its words begin
  let statusAt = 0;                         // when a catch's under and step lines may show
  let underAfter = UNDER_AFTER_WORDS;       // how long after the last word the under and step lines come
  let underOn = false;
  let hintOn = false;
  let told = false;                         // settle() was told for this card
  let typed: string | null = null;          // the last text typed out letter by letter since the lights came on: coming back to it shows it whole
  let motion: Motion | null = null;
  let motionAt = 0;
  const seen: Record<Named, string> = { title: '', right: '', under: '', step: '' };
  const flashUntil: Record<Named, number> = { title: 0, right: 0, under: 0, step: 0 };

  // A fade to dark.
  let fadeAt = 0;
  let fadeFrom: Screen | null = null;

  /** Brings the state up to time t: the words that are due, the lines under them, the end of a fade. */
  function advance(t: number): void {
    if (phase === 'fade' && t >= fadeAt + FADE_STEPS * FADE_STEP) {
      phase = 'dark';
      fadeFrom = null;
    }
    if (phase !== 'lit') return;
    while (words.doneAt === null && words.nextAt <= t) {
      const at = words.nextAt;
      if (words.shown < words.units.length) {
        words.shown = words.pace === 0 ? words.units.length : words.shown + 1;
        words.lastAt = at;
      }
      if (words.shown >= words.units.length) {
        words.doneAt = at;
        break;
      }
      words.nextAt = at + unitMs(words, words.shown - 1);
    }
    if (words.doneAt !== null) {
      if (t >= words.doneAt + underAfter) underOn = true;
      if (t >= words.doneAt + underAfter + HINT_AFTER_UNDER) hintOn = true;
    }
  }

  /** New text on the same card: go on from what is already shown when it starts with it, else start over. */
  function rewrite(next: Screen['words'], t: number): void {
    const old = words;
    const shownText = old.shown === 0 ? '' : old.full.slice(0, old.ends[old.shown - 1]);
    const fresh = reveal(next, 0, limit(next));
    const keep = next.by === old.by && next.full.startsWith(shownText);
    words = { ...fresh, shown: keep ? Math.min(old.shown, fresh.units.length) : 0, lastAt: keep ? old.lastAt : null, nextAt: old.nextAt, doneAt: old.doneAt };
    if (keep && words.shown >= words.units.length && old.doneAt !== null) return;
    // The text grew or starts over: the under line and the hint wait for its new last letter again.
    words.doneAt = null;
    underOn = false;
    hintOn = false;
    told = false;
    if (t < wordsAt) words.nextAt = wordsAt;
    else if (words.shown > 0 && words.lastAt !== null) words.nextAt = Math.max(t, words.lastAt + unitMs(words, words.shown - 1));
    else words.nextAt = t;
  }

  /** Fresh words and lines for a card, its words beginning at `at`, its under and step lines `after` ms past its last word. */
  function begin(s: Screen, at: number, status: number, after = UNDER_AFTER_WORDS): void {
    words = reveal(s.words, at, limit(s.words));
    wordsAt = at;
    statusAt = status;
    underAfter = after;
    underOn = false;
    hintOn = false;
    told = false;
  }

  function lightUp(s: Screen, m: Motion | null, t: number): void {
    phase = 'lit';
    fadeFrom = null;
    lightFrom = t;
    typed = null;
    const at = t + wordsAfterLight(s);
    begin(s, at, at);
    motion = m;
    motionAt = t + LIGHT_TO_WORDS;
    for (const k of NAMED) {
      seen[k] = '';
      flashUntil[k] = 0;
    }
  }

  /** How long after the lights begin a card's words come: with the third step when it has no pace. */
  function wordsAfterLight(s: Screen): number {
    return s.words.pace === 0 ? LIGHT_STEP_3 : LIGHT_TO_WORDS;
  }

  function lighting(t: number): boolean {
    return lightFrom !== null && t < lightFrom + LIGHT_TO_WORDS;
  }

  function fidgetAt(b: Screen, t: number, e: number): Screen['fidget'] {
    if (b.fidget === null) return null;
    const step = e < LIGHT_STEP_2 ? 0 : e < LIGHT_STEP_3 ? 1 : 2;
    if (motion === null) return { ...b.fidget, dim: (2 - step) as Dim };
    if (t < motionAt) {
      const dim = (2 - step) as Dim;
      if (motion.arrive === undefined) return { pose: motion.pose, frame: 0, dim };
      return { pose: motion.arrive, frame: Math.max(0, Math.min(step, deps.frames(motion.arrive) - 1)), dim };
    }
    const i = Math.floor((t - motionAt) / motion.ms);
    const n = motion.frames.length;
    return { pose: motion.pose, frame: motion.frames[motion.loop ? i % n : Math.min(i, n - 1)], dim: b.fidget.dim };
  }

  /** The lit card's screen at time t. Called once per wake, as time moves on, since it starts and ends flashes. */
  function litScreen(b: Screen, t: number): Screen {
    const e = lightFrom === null ? Infinity : t - lightFrom;
    const cap: Level = e < LIGHT_STEP_2 ? 1 : e < LIGHT_STEP_3 ? 2 : 4;
    const status = card.k === 'catch' ? t >= statusAt : underOn;
    const text: Record<Named, string> = {
      title: b.title.text,
      right: e < LIGHT_STEP_2 ? '' : b.right.text,
      under: status ? b.under.text : '',
      step: status ? b.step.text : '',
    };
    for (const k of NAMED) {
      if (text[k] === seen[k]) continue;
      seen[k] = text[k];
      const flash = b[k].flash ?? 0;
      flashUntil[k] = e >= LIGHT_STEP_3 && flash > 0 && text[k] !== '' ? t + flash : 0;
    }
    const level = (k: Named, own: Level): Level => (t < flashUntil[k] ? 4 : own);
    const line = <L extends Line>(k: Named, l: L): L => ({ ...l, text: text[k], level: level(k, l.level) });
    return {
      title: { ...line('title', b.title), level: Math.min(cap, level('title', b.title.level)) as Level, markLevel: Math.min(cap, b.title.markLevel) as Level },
      right: line('right', b.right),
      words: { ...b.words, text: t < wordsAt ? '' : revealed(words) },
      under: line('under', b.under),
      step: line('step', b.step),
      hint: hintOn ? b.hint : '',
      fidget: fidgetAt(b, t, e),
      menu: b.menu,
      ...chatAt(b.chat, (l) => Math.min(cap, l) as Level),
    };
  }

  /** A step of the fade, from the screen that was up when the lens was told to go dark. */
  function fadeScreen(from: Screen, step: number): Screen {
    const down = <L extends Line>(l: L): L => (l.text === '' ? l : { ...l, level: stepDown(l.level, step) });
    return {
      ...from,
      title: { ...down(from.title), markLevel: from.title.mark === null ? from.title.markLevel : stepDown(from.title.markLevel, step) },
      right: down(from.right),
      words: down(from.words),
      under: down(from.under),
      step: down(from.step),
      hint: '',
      fidget: from.fidget && { ...from.fidget, dim: step as Dim },
      ...chatAt(from.chat, (l) => stepDown(l, step)),
    };
  }

  function screenAt(t: number): Screen | null {
    if (phase === 'fade' && fadeFrom !== null) return fadeScreen(fadeFrom, Math.min(FADE_STEPS, 1 + Math.floor((t - fadeAt) / FADE_STEP)));
    if (base === null) return null;
    return phase === 'lit' ? litScreen(base, t) : base;
  }

  /** The next moment something on the lens changes, after t. */
  function nextChange(t: number): number | null {
    const due: number[] = [];
    if (phase === 'fade') {
      for (let i = 1; i <= FADE_STEPS; i++) due.push(fadeAt + i * FADE_STEP);
    } else if (phase === 'lit') {
      if (lightFrom !== null) due.push(lightFrom + LIGHT_STEP_2, lightFrom + LIGHT_STEP_3);
      if (motion !== null) {
        if (t < motionAt) due.push(motionAt);
        else if (motion.ms > 0) {
          const i = Math.floor((t - motionAt) / motion.ms);
          if (motion.loop ? motion.frames.length > 1 : i < motion.frames.length - 1) due.push(motionAt + (i + 1) * motion.ms);
        }
      }
      if (words.doneAt === null) due.push(words.nextAt);
      else due.push(words.doneAt + underAfter, words.doneAt + underAfter + HINT_AFTER_UNDER);
      if (card.k === 'catch') due.push(statusAt);
      for (const k of NAMED) due.push(flashUntil[k]);
    }
    const later = due.filter((at) => at > t);
    return later.length === 0 ? null : Math.min(...later);
  }

  /** Whether the lit card shows everything it has: its words, the lines under them and its hint. */
  function settledAt(t: number): boolean {
    if (phase !== 'lit' || words.doneAt === null || !hintOn) return false;
    return card.k === 'catch' ? t >= statusAt : underOn;
  }

  function paint(t: number, force = false): void {
    const s = screenAt(t);
    if (s !== null && (force || last === null || JSON.stringify(s) !== JSON.stringify(last))) {
      last = s;
      deps.show(s);
    }
    if (!told && settledAt(t)) {
      told = true;
      deps.settle?.();
    }
    cancelWake?.();
    cancelWake = null;
    const at = nextChange(t);
    if (at !== null) cancelWake = clock.after(at - t, tick);
  }

  function tick(): void {
    const t = clock.now();
    advance(t);
    paint(t);
  }

  return {
    set(next) {
      const t = clock.now();
      advance(t);
      if (next.k === 'dark') {
        if (phase === 'lit' && last !== null) {
          phase = 'fade';
          fadeAt = t;
          fadeFrom = last;
          motion = null;
        }
        card = next;
        base = deps.screen(next);
        paint(t);
        return;
      }
      const s = deps.screen(next);
      const m = deps.motion(next);
      if (phase !== 'lit') {
        lightUp(s, m, t);
      } else if (next.k !== card.k) {
        if (lighting(t)) {
          // Still coming on: the new card takes the rest of the same light-up.
          const from = lightFrom ?? t;
          begin(s, from + wordsAfterLight(s), from + wordsAfterLight(s));
          motion = m;
          motionAt = from + LIGHT_TO_WORDS;
        } else {
          lightFrom = null;
          if (words.by === 'letter' && words.doneAt !== null) typed = words.full;
          if (s.words.pace === 0) begin(s, t, t, 0);
          else if (s.words.by === 'letter' && s.words.full === typed) begin({ ...s, words: { ...s.words, pace: 0 } }, t, t, 0);
          else if (s.words.by === 'letter') begin(s, t, t);
          else begin(s, t + CUT_TO_WORDS, t);
          if (!sameMotion(motion, m)) {
            motion = m;
            motionAt = t;
          }
        }
      } else {
        rewrite(s.words, t);
        if (!sameMotion(motion, m)) {
          motion = m;
          motionAt = lighting(t) ? (lightFrom ?? t) + LIGHT_TO_WORDS : t;
        }
      }
      card = next;
      base = s;
      advance(t);
      paint(t);
    },

    card: () => card,

    settled() {
      tick();
      return phase === 'dark' || settledAt(clock.now());
    },

    redraw() {
      const t = clock.now();
      advance(t);
      base = deps.screen(card);
      if (phase === 'lit') rewrite(base.words, t);
      advance(t);
      paint(t, true);
    },
  };
}
