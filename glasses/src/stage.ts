// The stage: turns each card into screens over time, as the approved demo moved, paced for a lane that carries one
// write at a time. From dark the title comes on in three steps and the mark is written once with the third; under a
// held finger, on the home card and on a chat-look card everything comes at once. What the wearer said shows as it is
// heard, from the first step, what Fidget writes is typed letter by letter, the lines under them follow, and Fidget is
// written once as he arrives, then plays his frames (a loop three times at most). A failed card's pulse is the
// renderer's, paced by the lane. The lens goes dark with the words and the title at 1, then the dark page. Every
// moment is computed from the clock; a timer only wakes the stage, so a stalled one catches up.

import type { Clock } from './clock';
import type { Card, Glow, Level, Line, Motion, PoseName, Screen } from './types';

const LIGHT_STEP_2 = 90;            // title and mark at 2, the right label on, Fidget at dim 1
const LIGHT_STEP_3 = 190;           // title and mark at their own levels, Fidget at dim 0
const LIGHT_TO_WORDS = 430;         // the card's own motion and its first letter (a card with no pace shows its words at once)
const AFTER_COMMA = 70;             // what Fidget types: after a comma
const AFTER_STOP = 140;             // and after '.', '?' or '!'
const UNDER_AFTER_WORDS = 260;
const HINT_AFTER_UNDER = 340;
const FADE_MS = 160;                // two text writes (the words and the title at 1), then the dark page
const PASSES = 3;                   // a loop of Fidget's runs this many times at most, then rests on its first frame
const BARS_AFTER = 540;             // the home card's bars light up once they and Fidget have landed
const BAR_STEP = 80;                // a text write a step
const BAR_LIGHT = [2, 3, 2, 1] as const;
const BAR_PASSES = 3;

type Named = Glow;
const NAMED: Named[] = ['title', 'right', 'under', 'step'];

interface Reveal {
  full: string;
  units: string[];           // the letters (a space is a letter too)
  ends: number[];            // where each letter ends in `full`
  pace: number;
  shown: number;             // letters shown so far
  lastAt: number | null;     // when the last of them came
  nextAt: number;            // when the next one comes (or the reveal ends, for an empty text)
  doneAt: number | null;     // when every letter was shown
}

/** The letters of a text that begin within its first `limit` characters: what the lens can show. Once they are all out, the whole text is. */
function reveal(words: Screen['words'], at: number, limit = words.full.length): Reveal {
  const units: string[] = [];
  const ends: number[] = [];
  for (const m of words.full.matchAll(/[\s\S]/gu)) {
    if ((m.index ?? 0) >= limit) break;
    units.push(m[0]);
    ends.push((m.index ?? 0) + m[0].length);
  }
  return { full: words.full, units, ends, pace: words.pace, shown: 0, lastAt: null, nextAt: at, doneAt: null };
}

/** The text of the first `count` letters. A typed line does not draw a space on its own: it comes with the letter after it. */
function upTo(r: Reveal, count: number): string {
  if (count >= r.units.length) return r.full;
  if (count === 0) return '';
  return r.full.slice(0, r.ends[count - 1]).trimEnd();
}

const revealed = (r: Reveal): string => upTo(r, r.shown);

/** The pause a word earns by how it ends: after a comma, or after '.', '?' or '!'. */
function pauseAfter(word: string): number {
  const end = word.replace(/["'’”)\]]+$/u, '').slice(-1);
  if (end === ',') return AFTER_COMMA;
  if (end === '.' || end === '?' || end === '!') return AFTER_STOP;
  return 0;
}

/** How long letter i stays before the next one comes. */
function unitMs(r: Reveal, i: number): number {
  if (r.pace === 0) return 0;
  // A letter pauses only where its word ends, so '16.42' runs on and '16.42,' waits.
  const next = r.full.charAt(r.ends[i]);
  if (next !== '' && !/\s/u.test(next)) return r.pace;
  const word = r.full.slice(0, r.ends[i]).split(/\s/u).pop() ?? '';
  return r.pace + pauseAfter(word);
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
  caughtUp?: () => boolean;                // whether the glass shows every word the stage last wanted; always, when left out
}): { set(card: Card): void; card(): Card; settled(): boolean; redraw(): void; hold(on: boolean): void; freeze(on: boolean): void; landed(): void } {
  const { clock } = deps;
  const limit = (words: Screen['words']): number => deps.visible?.(words.full) ?? words.full.length;

  let card: Card = { k: 'dark' };
  let base: Screen | null = null;           // screen(card), as it came
  let phase: 'dark' | 'lit' | 'fade' = 'dark';
  let last: Screen | null = null;           // the screen shown last
  let cancelWake: (() => void) | null = null;

  let held = false;                         // a finger is on the temple: a card comes at once, with no steps
  let frozenAt: number | null = null;       // the lane carries a write that is not a letter: the letters wait for it
  // A lit card.
  let lightFrom: number | null = null;      // when its lights began to come on in steps; null for a card that came whole
  let cardAt = 0;                           // when the card came
  let words = reveal({ text: '', level: 0, full: '', pace: 0 }, 0);
  let wordsAt = 0;                          // when its words begin
  let statusAt = 0;                         // when a catch's under and step lines may show
  let underAfter = UNDER_AFTER_WORDS;       // how long after the last letter the under and step lines come
  let underOn = false;
  let hintOn = false;
  let told = false;                         // settle() was told for this card
  let typed: string | null = null;          // the last text typed out letter by letter since the lights came on: coming back to it shows it whole
  let motion: Motion | null = null;
  let motionAt = 0;
  let still = false;                        // a whisper kept as an answer: Fidget stays as he is for as long as it is up
  const seen: Record<Named, string> = { title: '', right: '', under: '', step: '' };
  const flashUntil: Record<Named, number> = { title: 0, right: 0, under: 0, step: 0 };

  // A fade to dark.
  let fadeAt = 0;
  let fadeFrom: Screen | null = null;

  /** Brings the state up to time t: the words that are due, the lines under them, the end of a fade. */
  function advance(t: number): void {
    if (phase === 'fade' && t >= fadeAt + FADE_MS) {
      phase = 'dark';
      fadeFrom = null;
    }
    if (phase !== 'lit') return;
    const lettersAt = frozenAt ?? t;
    while (words.doneAt === null && words.nextAt <= lettersAt) {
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
    const keep = next.full.startsWith(shownText);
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

  /** Fresh words and lines for a card, its words beginning at `at`, its under and step lines `after` ms past its last letter. */
  function begin(s: Screen, at: number, status: number, after = UNDER_AFTER_WORDS): void {
    words = reveal(s.words, at, limit(s.words));
    wordsAt = at;
    statusAt = status;
    underAfter = after;
    underOn = false;
    hintOn = false;
    told = false;
  }

  /** Whether a card lights up in steps: not under a held finger, not the home card, not a whisper, and not a card that comes with its own page (the chat look, a new message). */
  function stepped(s: Screen): boolean {
    return !held && s.lead === undefined && s.chat === undefined && s.quiet !== true && s.whole !== true;
  }

  function lightUp(s: Screen, m: Motion | null, t: number): void {
    phase = 'lit';
    still = false;
    fadeFrom = null;
    lightFrom = stepped(s) ? t : null;
    cardAt = t;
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

  /** How long after the lights begin a card's words come: at once when they have no pace or the card has no steps. */
  function wordsAfterLight(s: Screen): number {
    return stepped(s) && s.words.pace > 0 ? LIGHT_TO_WORDS : 0;
  }

  function lighting(t: number): boolean {
    return lightFrom !== null && t < lightFrom + LIGHT_TO_WORDS;
  }

  /** When Fidget's frames begin: on a whisper, once its words are whole and shown, so his two frames come after the letters. */
  function motionFrom(): number {
    if (base?.quiet !== true) return motionAt;
    return words.doneAt === null || base.streaming === true ? Infinity : Math.max(motionAt, words.doneAt);
  }

  /** Fidget at time t: as he arrives, the last frame of his arriving pose, written once; then his frames, a loop three times at most. */
  function fidgetAt(b: Screen, t: number): Screen['fidget'] {
    if (b.fidget === null) return null;
    const { dim } = b.fidget;
    if (motion === null) return b.fidget;
    const from = motionFrom();
    if (t < from) {
      if (motion.arrive === undefined) return { pose: motion.pose, frame: motion.frames[0] ?? 0, dim };
      return { pose: motion.arrive, frame: deps.frames(motion.arrive) - 1, dim };
    }
    const i = Math.floor((t - from) / motion.ms);
    const n = motion.frames.length;
    const frame = motion.loop ? (i >= PASSES * n ? motion.frames[0] : motion.frames[i % n]) : motion.frames[Math.min(i, n - 1)];
    return { pose: motion.pose, frame, dim };
  }

  /** The last frame index a motion changes at, counted from its start. */
  function lastFrame(m: Motion): number {
    return m.loop ? PASSES * m.frames.length : m.frames.length - 1;
  }

  /** The home card's bars at time t: one bar at a time goes 2, 3, 2, 1, three passes, then they rest. */
  function barsAt(b: Screen, t: number): Screen['bars'] {
    if (b.bars === undefined) return undefined;
    const k = Math.floor((t - cardAt - BARS_AFTER) / BAR_STEP);
    if (k < 0 || k >= BAR_PASSES * 3 * BAR_LIGHT.length) return b.bars;
    const out: [Level, Level, Level] = [...b.bars];
    out[Math.floor(k / BAR_LIGHT.length) % 3] = BAR_LIGHT[k % BAR_LIGHT.length];
    return out;
  }

  /** Whether letters are still to come: some not shown yet, or more words still being written. */
  function typingAt(b: Screen, t: number): boolean {
    return t >= wordsAt && (words.doneAt === null || b.streaming === true) && words.pace > 0 && words.units.length > 0;
  }

  /** The lit card's screen at time t. Called once per wake, as time moves on, since it starts and ends flashes. */
  function litScreen(b: Screen, t: number): Screen {
    const e = lightFrom === null ? Infinity : t - lightFrom;
    const cap: Level = e < LIGHT_STEP_2 ? 1 : e < LIGHT_STEP_3 ? 2 : 4;
    const ramp = e < LIGHT_STEP_3;
    // A catch's lines come with its steps; a whisper's line with the card; any other card's after its words.
    const status = card.k === 'catch' ? t >= statusAt : b.quiet === true || underOn;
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
    const eye: Glow[] = [...(ramp ? ['title' as const] : []), ...NAMED.filter((k) => (b[k].flash ?? 0) > 0)];
    const bars = barsAt(b, t);
    return {
      // The mark and Fidget are written once each, at their own levels, when the title has come all the way on.
      title: { ...line('title', b.title), level: Math.min(cap, level('title', b.title.level)) as Level, mark: ramp ? null : b.title.mark },
      right: line('right', b.right),
      words: { ...b.words, text: t < wordsAt ? '' : revealed(words) },
      under: line('under', b.under),
      step: line('step', b.step),
      // The home card's hint and a chat-look card's stand from the start: what a tap and a swipe do there does not wait
      // for its words, and a chat-look card's page carries its hint, so it costs no write of its own. So does a new message's.
      hint: hintOn || b.lead !== undefined || b.chat !== undefined || b.whole === true ? b.hint : '',
      fidget: ramp ? null : fidgetAt(b, t),
      menu: b.menu,
      ...(b.chat === undefined ? {} : { chat: b.chat }),
      ...(b.above === undefined ? {} : { above: b.above }),
      ...(b.stamp === undefined ? {} : { stamp: b.stamp }),
      ...(b.read === undefined ? {} : { read: b.read }),
      ...(b.whole === true ? { whole: true as const } : {}),
      ...(b.lead === undefined ? {} : { lead: b.lead }),
      ...(bars === undefined ? {} : { bars }),
      ...(b.leaving === true ? { leaving: true } : {}),
      ...(typingAt(b, t) ? { typing: true } : {}),
      ...(b.pulse === true ? { pulse: true } : {}),
      eye,
    };
  }

  /** The fade, from the screen that was up when the lens was told to go dark: its words and its title at 1, and nothing else changed. */
  function fadeScreen(from: Screen): Screen {
    const dim = <L extends Line>(l: L): L => (l.text === '' ? l : { ...l, level: Math.min(1, l.level) as Level });
    const { typing: _typing, pulse: _pulse, ...rest } = from;
    return { ...rest, title: dim(from.title), words: dim(from.words), eye: [] };
  }

  function screenAt(t: number): Screen | null {
    if (phase === 'fade' && fadeFrom !== null) return fadeScreen(fadeFrom);
    if (base === null) return null;
    return phase === 'lit' ? litScreen(base, t) : base;
  }

  /** The next moment something on the lens changes, after t. */
  function nextChange(t: number): number | null {
    const due: number[] = [];
    if (phase === 'fade') {
      due.push(fadeAt + FADE_MS);
    } else if (phase === 'lit') {
      if (lightFrom !== null) due.push(lightFrom + LIGHT_STEP_2, lightFrom + LIGHT_STEP_3);
      const from = motionFrom();
      if (motion !== null && from !== Infinity) {
        if (t < from) due.push(from);
        else if (motion.ms > 0) {
          const i = Math.floor((t - from) / motion.ms);
          if (i < lastFrame(motion)) due.push(from + (i + 1) * motion.ms);
        }
      }
      if (base?.bars !== undefined) {
        const k = Math.floor((t - cardAt - BARS_AFTER) / BAR_STEP);
        if (k < BAR_PASSES * 3 * BAR_LIGHT.length) due.push(cardAt + BARS_AFTER + Math.max(0, k + 1) * BAR_STEP);
      }
      if (words.doneAt === null) due.push(words.nextAt);
      else due.push(words.doneAt + underAfter, words.doneAt + underAfter + HINT_AFTER_UNDER);
      if (card.k === 'catch') due.push(statusAt);
      for (const k of NAMED) due.push(flashUntil[k]);
    }
    const later = due.filter((at) => at > t);
    return later.length === 0 ? null : Math.min(...later);
  }

  /** Whether the lit card shows everything it has, on the glass and not only here: its words, the lines under them and its hint. */
  function settledAt(t: number): boolean {
    if (phase !== 'lit' || words.doneAt === null) return false;
    if (base?.quiet === true) {
      // A whisper has no hint and its line came with it: it is settled once its words are whole and shown.
      if (base.streaming === true) return false;
    } else if (!hintOn || !(card.k === 'catch' ? t >= statusAt : underOn)) {
      return false;
    }
    return deps.caughtUp?.() ?? true;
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
        // A lit card on the shared page dims its words and title first; a chat-look card, a new message's, or one already leaving goes at once.
        if (phase === 'lit' && last !== null && last.chat === undefined && last.whole !== true && last.leaving !== true) {
          phase = 'fade';
          fadeAt = t;
          fadeFrom = last;
          motion = null;
        } else {
          phase = 'dark';
          fadeFrom = null;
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
        } else if (card.k === 'whisper' && next.k === 'answer') {
          // A whisper the wearer kept: its words go on from where they are, and Fidget stays as he is.
          still = true;
          cardAt = t;
          const was = words;
          begin(s, t, t);
          words = was;
          rewrite(s.words, t);
        } else {
          lightFrom = null;
          still = false;
          cardAt = t;
          if (base !== null && base.words.pace > 0 && words.doneAt !== null) typed = words.full;
          if (s.words.pace === 0) begin(s, t, t, 0);
          else if (s.words.full === typed) begin({ ...s, words: { ...s.words, pace: 0 } }, t, t, 0);
          else begin(s, t, t);
          if (!sameMotion(motion, m)) {
            motion = m;
            motionAt = t;
          }
        }
      } else {
        rewrite(s.words, t);
        // The same card with other lines under its words (Stopped, then waiting again): they and the hint must land again
        // before the card has settled.
        if (base !== null && (base.under.text !== s.under.text || base.step.text !== s.step.text)) {
          underOn = false;
          hintOn = false;
          told = false;
        }
        if (!still && !sameMotion(motion, m)) {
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

    hold(on) {
      held = on;
    },

    freeze(on) {
      const t = clock.now();
      if (on) {
        if (frozenAt !== null) return;
        advance(t);
        frozenAt = t;
        return;
      }
      if (frozenAt === null) return;
      // The letters go on from where they stopped, at their own pace, as if the write had taken no time.
      const d = t - frozenAt;
      frozenAt = null;
      if (phase === 'lit' && words.doneAt === null && words.shown > 0) {
        words.nextAt += d;
        if (words.lastAt !== null) words.lastAt += d;
      }
      advance(t);
      paint(t);
    },

    settled() {
      tick();
      return phase === 'dark' || settledAt(clock.now());
    },

    landed() {
      tick();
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
