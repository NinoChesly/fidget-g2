// The tour: Fidget shows the app himself, first on the phone (P0 to P5), then on the glasses (G0 to G14), on the
// sample inbox. Its last step before the bye (G13) offers the wearer's own messages: a Chesly key pasted on the phone. Input and the server's events come here first; what the tour does not use goes on to the controller.
// The cards the wearer meets are the app's own; the tour adds his speech box and the yard he moves in, and its own
// cards for the prompts. A step that teaches a gesture waits for it, and after 15 s of waiting (with nothing heard
// for 5) Fidget does it himself, as the phone's button would.

import type { ServerEvent } from '@fidget/shared';
import type { Clock } from './clock';
import { keyLooksRight } from './key';
import { CORNER, FOR_ME, FRIEND, PROMPT, STAGE } from './tour-copy';
import type { TourView } from './tour-phone';
import type { Card, Input, Level } from './types';
import { SPOT, TOUR_FRAMES, type YardFrame } from './yard';
import type { Measure } from './renderer';

export type PhoneStep = 'P0' | 'P1' | 'P1b' | 'P2' | 'P3' | 'P3b' | 'P4' | 'P5';
export type LensStep = 'G0' | 'G1' | 'G2' | 'G3' | 'G4' | 'G4b' | 'G5' | 'G6' | 'G7' | 'G8' | 'G8b' | 'G9' | 'G10' | 'G11' | 'G12' | 'G13' | 'G14' | 'off';
export type Stored = '' | 'phone' | 'done' | 'skipped';
/** What the phone's black card shows: the splash, a screen's sample card (never sent to the glasses), or the lens itself. */
export type LensCard = 'splash' | 'P1' | 'P1b' | 'P2' | 'P3' | 'P3b' | 'P4' | 'live';

type Two = readonly [string, string];
export interface SayBox { place: 'stage' | 'corner'; lines: Two; level: Level }
/** What the tour lays over the lens: his speech box, and where he stands in the yard (null: the empty yard). */
export interface TourLook { box: SayBox | null; yard: YardFrame | null }

export const TOUR_KEY = 'fidget.tour';
export const HELP_MS = 15_000;       // a waiting step's help, after this long
export const QUIET_MS = 5_000;       // and only once nothing has been heard for this long
export const HELP_ACT_MS = 1_500;    // what he says he will do, then he does it
export const ASK_WAIT_MS = 12_000;   // G12: how long the tour waits for a question of the wearer's
export const FRIEND_LEAD_MS = 2_500;  // G12: from the wearer's remark to the friend's question
export const FRIEND_WAIT_MS = 12_000;  // G12: how long after the friend's line the tour waits for its whisper
export const REPLY_WAIT_MS = 8_000;  // G7: how long after the send Mia's reply may take
export const REPLY_AFTER_MS = 4_000; // G7: a message sooner than this after the send is not her reply (she answers 5 s after it)
export const AWAY_MS = 3_000;        // an error's line, before the next step
export const SOURCE_MS = 5_000;      // G11: her message, before G12
export const AWAKE_MS = 3_000;       // G4, before G5
export const SENT_ON_MS = 2_000;     // G8b: the sent card, before G9
export const FADE_IN_MS = 300;       // G1's fade, before G2
export const HELP_RETRY_MS = 6_000;  // a line said for the wearer that nothing was heard of in this long is said again, typed
export const KEY_HOW_MS = 3_200;     // G13: his first line, before he says where the key goes
export const KEY_WAIT_MS = 90_000;   // G13: how long he waits for a key with nothing typed, before the bye
export const KEY_CHECK_MS = 12_000;  // G13: how long a key's answer may take, before it counts as none
export const KEY_IN_MS = 2_600;      // G13: his line once the key works, before the bye
export const KEEP_MS = 6_000;        // G8: how often the server is told her card is still up (it counts it as up for at least 8 s)
const ON_MS = 2_500;                 // a line that only tells ("Later, then. Let's go on."), before the next step
const BOUND_MS = 170;                // a frame of a hop
const TALK_MS = 260;                 // a frame of his talking
const HEAR_MS = 190;                 // a frame of his hearing
const POINT_MS = 300;                // a frame of his pointing
const READ_MS = 320;                 // a frame of his reading
const POSE_MS = 430;                 // a frame of a pose that is not a loop
const WAVE_MS = 330;                 // a frame of his wave
const BLINK = { every: 4000, ms: 160, times: 3 };   // G1: three blinks, then he rests (no loop without an end)
const PASSES = 3;
const SETTLE_POLL_MS = 100;
// G2, from its first page: the call from off stage, his bounds in, the two lines, and on.
const HELLO = { bound: 300, first: 1200, second: 3600, end: 6000 };
// G3: the line, his bounds off, the box going out, the dark lens, its hint and his peek.
const SIGHT = { leave: 2200, fade: 2900, step: 80, hint: 1500, peek: 6000 };
const BYE = { lines: 500, fade: 3500, step: 150 };   // the card's lines empty first, then he says bye

const F = TOUR_FRAMES;
const twice = <T>(list: readonly T[], n = PASSES): T[] => Array.from({ length: n }, () => list).flat();

/** The speech box's two places, measured from every line each ever holds: lens text in a box of the chat cards' family. */
export function sayBoxes(measure: Measure): Record<SayBox['place'], { x: number; y: number; w: number; h: number }> {
  const room = 2 * (1 + 4 + measure.width('  '));   // border, padding and the two spaces each line starts with, on both sides
  const widest = (all: Two[]) => Math.ceil(Math.max(...all.flat().map((l) => measure.width(l)))) + room;
  const flat = (v: unknown): Two[] => (Array.isArray(v) ? [v as unknown as Two] : Object.values(v as Record<string, Two>));
  const stage = widest(Object.values(STAGE));
  const corner = widest(Object.values(CORNER).flatMap(flat));
  return {
    stage: { x: 228, y: 110, w: stage, h: 64 },
    corner: { x: 568 - corner, y: 146, w: corner, h: 64 },
  };
}

export interface TourHost {
  clock: Clock;
  store: { get(key: string): Promise<string>; set(key: string, value: string): Promise<void> };
  keeps: boolean;                                   // fidget.tour is read and stored: not while a script plays
  look(look: TourLook | null): void;               // the box and the yard over the lens; null gives the lens back to the app
  splash(): Promise<void>;                         // G0, every start: resolves once the lens is dark again
  put(card: Card): void;                           // a card on the lens, through the controller
  card(): Card;                                    // the card that is up
  settled(): boolean;                              // the lens shows it whole
  input(i: Input): void;                           // a gesture as the wearer's, to the controller
  say(text: string, who?: 'self' | 'other'): boolean; // typed to him, or with who, overheard in that voice; false when it could not go out
  pass(e: ServerEvent): void;                      // an event the tour held, let through to the controller
  drop(): void;                                    // a line the tour has no use for ends on the server
  keep(): void;                                    // the card about someone is still up: the server keeps them on the lens
  online(): boolean;                               // the link to the server is up
  touring(on: boolean): void;                      // the session on the sample inbox, hearing everything; then back
  reschedule(): void;                              // what the tour keeps up has changed
  listen(): 'always' | 'hold';
  voices(): 'all' | 'mine';
  setListen(mode: 'always' | 'hold'): void;
  setVoices(mode: 'all' | 'mine'): void;
  phone(view: TourView | null): void;              // the tour's phone screens; null gives the page back
  lensCard(what: LensCard): void;
  reached?(where: LensStep | PhoneStep): void;     // a new step, on the lens or the phone, for the log
  // G4b: the reading that teaches his voice begins, its card on the lens; false when it cannot (a voice kept already, no
  // microphone, no session), and the step is passed over. unread: it ends with nothing kept, and the lens goes dark.
  read?(): boolean;
  unread?(): void;
  // A page with no glasses (a browser): its own microphone, which he turns on himself, and whether a voice is taught, since
  // until one is the page takes every voice as his.
  page?: { micOn(): boolean; turnOn(): void; taught(): boolean };
  // G13: the wearer's own messages. kept: a Chesly key is kept already. use: the tour's session on the sample inbox ends, and
  // one opens on his own inbox with this key. back: that key is dropped, and the tour's session is back. A host without it has
  // no such step (a script, which plays on the sample inbox whatever key is kept).
  key?: { kept(): boolean; use(key: string): void; back(): void };
}

export interface Tour {
  start(how: 'stored' | 'fresh' | 'none'): Promise<void>;   // stored: as fidget.tour says; fresh: as a first open (a script); none: the splash only
  again(): void;                                    // "Show me around again": straight to G2, fidget.tour as it was
  input(i: Input): boolean;                         // true when the tour used it
  event(e: ServerEvent): boolean;                   // true when the tour held it or has no use for it
  seen(card: Card): void;                           // the controller put this card up
  stays(card: Card): boolean;                       // the controller keeps it past its own time
  act(): void; second(): void; end(): void;         // the phone's buttons
  mic(): void;                                      // the page's microphone went on or off
  key(key: string): void;                           // G13: the key pasted on the phone, to be tried
  typing(): void;                                   // G13: he is at the key's field: the wait begins again
  setListen(mode: 'always' | 'hold'): void; setVoices(mode: 'all' | 'mine'): void;   // P4's choices
  step(): LensStep;
  phoneStep(): PhoneStep | null;
}

/** The steps that hear the wearer: anywhere else a line of his is ended and the tour goes on. */
const HEARS: ReadonlySet<LensStep> = new Set<LensStep>(['G5', 'G6', 'G8', 'G8b', 'G9', 'G10', 'G12']);
/** The events of a line, which a step that does not hear ends unseen. */
const LINE: ReadonlySet<string> = new Set<ServerEvent['t']>(['catch', 'heard', 'person', 'replying', 'step', 'words', 'draft', 'notfound', 'dismiss', 'offrecord']);
/** After an error card, the step the tour goes on to. */
const ON_AFTER: Partial<Record<LensStep, LensStep>> = { G5: 'G9', G6: 'G9', G7: 'G9', G8: 'G9', G8b: 'G9', G9: 'G12', G10: 'G12', G11: 'G12', G12: 'G14' };
/** The steps that wait for the server: with the link down they do not wait. */
const SERVER: ReadonlySet<LensStep> = new Set<LensStep>(['G5', 'G8', 'G9', 'G12']);
const PHONE_NEXT: Record<PhoneStep, PhoneStep | null> = { P0: 'P1', P1: 'P1b', P1b: 'P2', P2: 'P3', P3: 'P3b', P3b: 'P4', P4: 'P5', P5: null };

export function createTour(host: TourHost): Tour {
  const { clock } = host;
  let lens: LensStep = 'off';
  let phoneAt: PhoneStep | null = null;
  let glasses = false;           // the glasses part runs (G2 to G14)
  let again = false;             // shown again: fidget.tour is left as it was
  let stored: Stored = '';
  let before: Stored = '';       // fidget.tour before the glasses part began: what it goes back to when the network fails
  let pending: 'start' | 'again' | 'end' | null = null;   // asked for during the splash
  let paused = false;
  let net = false;               // the network went: fidget.tour goes back to what it was
  let heardAt = -Infinity;
  let beganAt = 0;
  let box: SayBox | null = null;
  let yard: YardFrame | null = null;
  let beats: (() => void)[] = [];
  let moves: (() => void)[] = [];   // his frames still to come: a motion of his own, which the next one he starts ends
  const held = new Map<string, Extract<ServerEvent, { t: 'incoming' }>>();   // new messages that came outside G7, newest per chat
  let lastIncoming: Extract<ServerEvent, { t: 'incoming' }> | null = null;
  let drops = 0;                 // G6: drafts swiped away
  let swiped = false;            // G8: the wearer left her message for later
  let replied = false;           // G7: her reply has come
  let answered = false;          // G12: a whisper or an answer came
  let misses = 0;                // G4b: readings not heard
  let keyAt: 'idle' | 'checking' | 'in' = 'idle';              // G13: nothing tried, a key being tried, a key that works
  let keyWrong: 'none' | 'refused' | 'plan' | 'down' = 'none';  // G13: why the last key did not work, for the phone
  let keyWait: (() => void) | null = null;                      // G13: the wait for a key, which typing begins again
  let own = false;               // a key worked: the session is the wearer's own inbox, and what comes from it is his
  let phoneShown = '';

  const now = () => clock.now();

  // ---- the lens and the phone

  function paint(): void {
    if (lens === 'off' || lens === 'G0') return;
    host.look({ box, yard });
    tell();
  }

  function say(lines: Two, place: SayBox['place'] = 'corner', level: Level = 4): void {
    box = { place, lines, level };
    paint();
  }

  function level(l: Level): void {
    if (box === null) return;
    box = { ...box, level: l };
    paint();
  }

  function hush(): void {
    box = null;
    paint();
  }

  function stand(f: YardFrame | null): void {
    yard = f;
    paint();
  }

  /** The phone's screen for where the tour is. */
  function view(): TourView | null {
    const page = host.page === undefined ? {} : { page: { micOff: micWanted(), taught: host.page.taught() } };
    const choices = { listen: host.listen(), voices: host.voices(), ...page };
    if (phoneAt !== null) return { screen: phoneAt, ...choices, says: null };
    if (!glasses) return null;
    const says = box === null ? null : box.lines;
    switch (lens) {
      case 'G3': case 'G5': case 'G6': case 'G8': case 'G8b': case 'G9': case 'G10':
        return { screen: lens, ...choices, says: null };
      case 'G4b': {
        const c = host.card();
        const read = c.k === 'reading' && c.state === 'reading' ? c.read : 0;
        return { screen: 'G4b', ...choices, says: null, read };
      }
      case 'G12':
        return { screen: answered ? 'G12w' : 'G12', ...choices, says: null };
      case 'G13':
        return { screen: 'G13', ...choices, says: null, key: { state: keyAt, problem: keyWrong } };
      case 'G14':
        return { screen: 'G14', ...choices, says: null };
      case 'off':
        return { screen: 'G14', ...choices, says: null, done: true };
      default:
        return { screen: 'watch', ...choices, says: says === null ? null : [says[0], says[1]] };
    }
  }

  function tell(): void {
    const v = view();
    const key = JSON.stringify(v);
    if (key === phoneShown) return;
    phoneShown = key;
    host.phone(v);
    // Once the tour is over the lens is dark, and the phone's card shows Fidget as the splash does, until Done.
    const over = lens === 'off' && glasses && phoneAt === null;
    host.lensCard(over || phoneAt === 'P0' ? 'splash' : phoneAt === null || phoneAt === 'P5' ? 'live' : phoneAt);
  }

  /** G4b waits for his reading while the page's own microphone is off: the phone's yellow button turns it on. */
  function micWanted(): boolean {
    if (lens !== 'G4b' || host.page === undefined || host.page.micOn()) return false;
    const c = host.card();
    return c.k === 'reading' && c.state !== 'done';
  }

  function persist(value: Stored): void {
    if (!host.keeps || again) return;
    stored = value;
    void host.store.set(TOUR_KEY, value);
  }

  // ---- time

  function at(ms: number, fn: () => void): void {
    beats.push(clock.after(ms, fn));
  }

  function clear(): void {
    for (const cancel of beats) cancel();
    beats = [];
    keyWait?.();
    keyWait = null;
    still();
  }

  /** The frames of the motion under way that have not been shown yet are never shown. */
  function still(): void {
    for (const cancel of moves) cancel();
    moves = [];
  }

  /** His frames one after another from `from` ms; returns when the last one is done. */
  function frames(list: readonly (YardFrame | null)[], ms: number, from = 0): number {
    list.forEach((f, i) => moves.push(clock.after(from + i * ms, () => stand(f))));
    return from + list.length * ms;
  }

  /** A motion that draws the eye: three passes at most, then he rests on `rest`. */
  function passes(list: readonly (YardFrame | null)[], ms: number, from: number, rest: YardFrame | null): number {
    const end = frames(twice(list), ms, from);
    moves.push(clock.after(end, () => stand(rest)));
    return end;
  }

  /** The waiting step's help: after `ms`, once nothing has been heard for 5 s, he says what he will do, then does it. */
  function help(lines: Two | (() => Two), act: () => void, ms = HELP_MS): void {
    const fire = (): void => {
      const quiet = now() - heardAt;
      if (quiet < QUIET_MS) return at(QUIET_MS - quiet, fire);
      say(typeof lines === 'function' ? lines() : lines);
      at(HELP_ACT_MS, act);
    };
    at(ms, fire);
  }

  /** Waits for the card the step wants to be up and whole on the lens, then runs `fn`; a change of step ends the wait. */
  function whenSettled(ok: (c: Card) => boolean, fn: () => void): void {
    const check = (): void => {
      if (ok(host.card()) && host.settled()) fn();
      else at(SETTLE_POLL_MS, check);
    };
    check();
  }

  // ---- the cards the tour puts up

  const card = (title: string, words: string, hint: string, more: Partial<Extract<Card, { k: 'tour' }>> = {}): Extract<Card, { k: 'tour' }> =>
    ({ k: 'tour', title, titleLevel: 2, words, wordsLevel: 2, hint, ...more });
  const blank = (hint = '') => card('', '', hint);
  const prompt = (words: string, whispers = false) => card(host.listen() === 'hold' ? PROMPT.holdTitle : PROMPT.title, words, '', whispers ? { whispers: true } : {});
  const promptFor = (step: LensStep) => (step === 'G5' ? prompt(FOR_ME.G5) : step === 'G9' ? prompt(FOR_ME.G9) : prompt(FOR_ME.G12, host.listen() === 'always'));
  const boxFor = (step: LensStep): Two => (step === 'G5' ? CORNER.tell[host.listen()] : step === 'G9' ? CORNER.ask : CORNER.anything[host.listen()]);

  // ---- the steps

  function go(step: LensStep): void {
    clear();
    lens = step;
    host.reached?.(step);
    if (step === 'G12') answered = false;
    if (step === 'G13') {
      keyAt = 'idle';
      keyWrong = 'none';
    }
    host.reschedule();
    if (!paused) begin(step);
    tell();
  }

  /** A step from its first line. A step reached by a real card (a draft, the sent card) keeps that card. */
  function begin(step: LensStep): void {
    beganAt = now();
    clear();
    // A step that needs the server does not wait for it while the link is down: it goes on as after an error.
    if (SERVER.has(step) && !host.online()) return gotAway(true);
    switch (step) {
      case 'G1': {
        const ready = phoneAt === 'P5' || phoneAt === null;
        host.put(blank(ready ? '' : PROMPT.waiting));
        box = { place: 'corner', lines: ready ? CORNER.ready : CORNER.waiting, level: 4 };
        stand(F.idle[0]);
        for (let i = 1; i <= BLINK.times; i++) {
          at(i * BLINK.every, () => stand(F.idle[1]));
          at(i * BLINK.every + BLINK.ms, () => stand(F.idle[0]));
        }
        return;
      }
      case 'G2':
        host.put(blank());
        box = { place: 'stage', lines: STAGE.hi, level: 4 };
        stand(null);
        frames(F.helloIn, BOUND_MS, HELLO.bound);
        at(HELLO.first, () => say(STAGE.hello, 'stage'));
        passes(F.helloTalk, TALK_MS, HELLO.first, F.helloTalk[0]);
        at(HELLO.second, () => say(STAGE.talk, 'stage'));
        passes(F.helloTalk, TALK_MS, HELLO.second, F.helloTalk[0]);
        at(HELLO.end, () => go('G3'));
        return;
      case 'G3': {
        host.put(blank());
        box = { place: 'stage', lines: STAGE.sight, level: 4 };
        stand(F.helloTalk[0]);
        passes(F.helloTalk, TALK_MS, 0, F.helloTalk[0]);
        frames(F.leave, BOUND_MS, SIGHT.leave);
        at(SIGHT.fade, () => level(2));
        at(SIGHT.fade + SIGHT.step, () => level(0));
        const dark = SIGHT.fade + 2 * SIGHT.step;
        at(dark, () => hush());
        at(dark + SIGHT.hint, () => host.put(blank(PROMPT.temple)));
        at(dark + SIGHT.peek, () => stand(F.peek[0]));
        help(CORNER.shyTap, () => go('G4'), dark + HELP_MS);
        return;
      }
      case 'G4':
        host.put(card(PROMPT.home, '', PROMPT.homeHint, { titleLevel: 4, lead: host.listen() === 'hold' ? PROMPT.holding : PROMPT.listening }));
        box = { place: 'corner', lines: CORNER.awake[host.listen()], level: 4 };
        stand(F.woke[0]);
        at(POSE_MS, () => stand(F.woke[1]));
        at(AWAKE_MS, () => go('G4b'));
        return;
      case 'G4b':
        // He asks for the reading, and its card stands on the lens; with none to be had the tour goes straight on.
        misses = 0;
        if (host.read?.() !== true) return go('G5');
        listenRead();
        return;
      case 'G5':
      case 'G9':
        host.put(promptFor(step));
        say(boxFor(step));
        hearing();
        help(CORNER.shySay, () => sayFor(step));
        return;
      case 'G6':
      case 'G8b':
        say(step === 'G6' ? CORNER.tell[host.listen()] : CORNER.same);
        stand(F.read[0]);
        passes(F.read, READ_MS, 0, F.read[0]);
        whenSettled((c) => c.k === 'draft' && c.state === 'waiting', () => {
          if (step === 'G6') say(host.page?.taught() === false ? CORNER.nothing : CORNER.promise);
          point('draft');
        });
        help(CORNER.shyTap, tap);
        return;
      case 'G7':
        say(CORNER.sent);
        stand(F.sent[0]);
        at(POSE_MS, () => stand(F.sent[1]));
        replied = false;
        at(REPLY_WAIT_MS, noReply);
        return;
      case 'G8':
        swiped = false;
        say(CORNER.incoming[host.listen()]);
        stand(F.idle[0]);
        keepHer();
        help(CORNER.shyAnswer, () => sayFor('G8'));
        return;
      case 'G10':
        stand(F.read[0]);
        whenSettled((c) => c.k === 'answer' && c.source !== null, () => {
          say(CORNER.where);
          point();
        });
        help(CORNER.shyTap, tap);
        return;
      case 'G11':
        hush();
        passes(F.read, READ_MS, away() ? frames(F.hopHome, BOUND_MS) : 0, F.read[0]);
        at(SOURCE_MS, () => go('G12'));
        return;
      case 'G12':
        // Her message is closed: the server is told, since it counts an answer as up for a while and lets no whisper over it.
        host.drop();
        host.put(promptFor('G12'));
        say(boxFor('G12'));
        hearing();
        if (host.listen() === 'hold') {
          help(CORNER.shySay, () => sayFor('G12'), ASK_WAIT_MS);
        } else {
          const fire = (): void => {
            const quiet = now() - heardAt;
            if (quiet < QUIET_MS) return at(QUIET_MS - quiet, fire);
            say(CORNER.friend);
            at(HELP_ACT_MS, () => {
              host.say(FRIEND.lead, 'self');
              at(FRIEND_LEAD_MS, () => {
                host.say(FOR_ME.G12, 'other');
                at(FRIEND_WAIT_MS, () => go(closing()));
              });
            });
          };
          at(ASK_WAIT_MS, fire);
        }
        return;
      case 'G13':
        // The tour was a sample inbox: here he pastes a Chesly key on the phone, for his own messages. A tap or a swipe
        // passes the step, and so does a long wait with nothing typed. Begun again (the app came back to the front), it
        // keeps a key that is being tried or has worked.
        if (keyAt === 'in') return keyIn();
        if (keyAt === 'checking') return keyWaits();
        host.put(blank(PROMPT.skip));
        say(CORNER.key);
        stand(F.raise[0]);
        passes(F.raise, POSE_MS, 0, F.raise[1]);
        at(KEY_HOW_MS, () => say(CORNER.keyHow));
        waitForKey();
        return;
      case 'G14': {
        const c = host.card();
        if (c.k !== 'dark') host.put({ k: 'dark' });
        at(BYE.lines, () => say(CORNER.bye[host.listen()]));
        passes(F.bye, WAVE_MS, BYE.lines, F.bye[0]);
        at(BYE.fade, () => level(1));
        at(BYE.fade + BYE.step, () => level(0));
        frames(F.byeFade, BYE.step, BYE.fade + 2 * BYE.step);
        at(BYE.fade + (2 + F.byeFade.length) * BYE.step, finish);
        return;
      }
      default:
        return;
    }
  }

  /**
   * G8: the tour holds her card past its own time, and the server counts a new message as up only for its time to read.
   * While her card is up the server is told so every few seconds, so a bare answer said to it still goes to her.
   */
  function keepHer(): void {
    if (host.card().k === 'incoming') host.keep();
    at(KEEP_MS, keepHer);
  }

  /**
   * G4b: he asks for the reading and listens, and after a while with nothing read he ends the step himself. With the
   * page's microphone off no sound ever reached him, so he says only that he goes on, and calls nobody shy.
   */
  function listenRead(): void {
    say(CORNER.read);
    hearing();
    help(() => (host.page?.micOn() === false ? CORNER.readNever : CORNER.shyRead), skipRead);
  }

  /** G4b ends with nothing kept: the reading stops, its card goes, and on to G5. */
  function skipRead(): void {
    if (lens !== 'G4b') return;
    host.unread?.();
    if (lens === 'G4b') go('G5');
  }

  /** He hears, at home: 0, 1, 2, then 1 held. */
  function hearing(): void {
    stand(F.hears[0]);
    frames([...F.hears.slice(1), F.hears[1]], HEAR_MS, HEAR_MS);
  }

  /**
   * He hops out and points at the hint line: three passes, then he holds his point. A waiting draft's hint is long, so he
   * points at it from the draft spot, right of its end; at a short hint from the point spot. Whatever he was playing (G6
   * and G8b's reading while the draft is typed) ends here, so he never stands at home between the hops.
   */
  function point(from: 'point' | 'draft' = 'point'): void {
    still();
    const [out, pose] = from === 'draft' ? [F.hopOutDraft, F.pointDraft] : [F.hopOut, F.point];
    const end = frames(out, BOUND_MS);
    passes(pose, POINT_MS, end, pose[0]);
  }

  /** Whether he stands away from home, at the spot he points from. */
  const away = (): boolean => yard !== null && yard.x !== SPOT.home;

  /** Back home from the draft spot, during the window. */
  function home(): void {
    if (!away()) return;
    clear();
    at(frames(F.hopHomeDraft, BOUND_MS), () => stand(F.idle[0]));
  }

  /** No reply in 8 s: a message held from earlier in the tour stands in for it, or he says she is quiet. */
  function noReply(): void {
    if (replied) return;
    const earlier = held.get('s_mia') ?? [...held.values()].at(-1);
    if (earlier !== undefined) {
      held.delete(earlier.person.chat);
      replied = true;
      host.pass(earlier);
      return;
    }
    say(CORNER.quiet);
    at(ON_MS, () => go('G9'));
  }

  // ---- G13: his own messages

  /** After G12: the step for his own messages, where the host can take a key, none is kept and the link is up; else the bye. */
  const closing = (): LensStep => (host.key !== undefined && !host.key.kept() && host.online() ? 'G13' : 'G14');

  /** The wait for a key: after it, with nothing typed, the bye. */
  function waitForKey(): void {
    keyWait?.();
    keyWait = clock.after(KEY_WAIT_MS, () => {
      keyWait = null;
      if (lens === 'G13' && keyAt === 'idle') go('G14');
    });
  }

  /**
   * The key pasted on the phone is tried: the tour's session ends for one on his own inbox with it, and the server's ready
   * or its refusal is the answer. He holds the mark up and waits, with nothing to say until it comes.
   */
  function useKey(text: string): void {
    const key = text.trim();
    if (lens !== 'G13' || keyAt !== 'idle' || host.key === undefined || !keyLooksRight(key)) return;
    if (!host.online()) return keyOut('down', false);
    clear();
    keyAt = 'checking';
    keyWrong = 'none';
    held.clear();   // what the sample inbox sent during the tour was the sample's
    box = null;
    host.key.use(key);
    keyWaits();
    tell();
  }

  /** A key is being tried: with no answer in time, it counts as none. There is nothing to pass now, so the hint goes. */
  function keyWaits(): void {
    host.put(blank());
    stand(F.raise[1]);
    at(KEY_CHECK_MS, () => keyOut('down', true));
  }

  /** The key works: from here the session is his own inbox. He says so, and the bye follows. */
  function keyIn(): void {
    keyAt = 'in';
    own = true;
    host.put(blank());
    say(CORNER.keyIn);
    stand(F.sent[0]);
    at(POSE_MS, () => stand(F.sent[1]));
    at(KEY_IN_MS, () => go('G14'));
  }

  /**
   * The key did not work, or nothing answered: it is dropped and the tour's session on the sample inbox is back (tried:
   * a session was opened with it), the phone says why, and he may try again or pass the step.
   */
  function keyOut(why: 'refused' | 'plan' | 'down', tried: boolean): void {
    clear();
    keyAt = 'idle';
    keyWrong = why;
    if (tried) host.key?.back();
    host.put(blank(PROMPT.skip));
    say(why === 'down' ? CORNER.keyDown : CORNER.keyNo);
    frames(F.lost, POSE_MS);
    waitForKey();
    tell();
  }

  /** The step is passed: the bye, on the sample inbox. While a key is tried or has worked, there is nothing to pass. */
  function skipKey(): void {
    if (lens === 'G13' && keyAt === 'idle') go('G14');
  }

  /** The end of G14: the box and Fidget have faded, and the lens is the app's again. */
  function finish(): void {
    clear();
    lens = 'off';
    host.reached?.('off');
    box = null;
    yard = null;
    host.look(null);
    host.touring(false);
    // A key that worked made the session his own: a message that came from it during the bye goes on to the controller.
    if (own) for (const e of held.values()) host.pass(e);
    held.clear();
    persist(net ? before : 'done');
    tell();
  }

  // ---- what the wearer does

  /** A tap, as from the glasses: the tour's own first, then the controller's. */
  function tap(): void {
    feed({ t: 'tap' });
  }

  function feed(i: Input): void {
    if (!input(i)) host.input(i);
  }

  /**
   * What a "for me" button (or the help) says, as the wearer would: out loud, so overheard in his voice. Only a heard line
   * joins the talk the server follows, and a friend's question in G12 counts only when the wearer has spoken in the last
   * minute; G12's own line is whispered for the same reason. In hold to talk, where only a held line is heard, it is typed.
   */
  function sayFor(step: 'G5' | 'G8' | 'G9' | 'G12'): void {
    const typed = host.listen() !== 'always';
    if (!(typed ? host.say(FOR_ME[step]) : host.say(FOR_ME[step], 'self'))) return gotAway(true);
    if (typed) return;
    // The server may leave an overheard line dark. Nothing heard of it in a few seconds: the same line, typed, which
    // is always for him. A friend's question in G12 still counts, since the overheard line joined the talk.
    const said = now();
    at(HELP_RETRY_MS, () => {
      if (lens === step && heardAt < said && !(step === 'G12' && answered)) host.say(FOR_ME[step]);
    });
  }

  /** The glasses part begins: from G1 with its fade, or straight away. */
  function startGlasses(): void {
    if (lens === 'G0') {
      pending = 'start';
      return;
    }
    glasses = true;
    phoneAt = null;
    before = stored;
    persist('skipped');   // leaving the app before the end leaves it skipped; the end says done
    host.touring(true);
    if (lens === 'G1' && !paused) {
      clear();
      level(1);
      stand(F.idleFade[0]);
      at(FADE_IN_MS, () => go('G2'));
      tell();
    } else {
      go('G2');
    }
  }

  function input(i: Input): boolean {
    if (lens === 'off') return false;
    switch (i.t) {
      case 'double':
      case 'menu':
        return false;
      case 'worn':
      case 'front':
        if (!i.on) pause();
        else resume();
        return false;
      case 'hold':
        return !HEARS.has(lens);
      default:
        break;
    }
    const press = i.t;
    const c = host.card();
    const own = c.k === 'tour' || c.k === 'dark';
    switch (lens) {
      case 'G1':
        if (press === 'tap') startGlasses();
        return true;
      case 'G4b':
        // A swipe skips the reading; a tap is the reading's (once more, on a missed try).
        if (press === 'up' || press === 'down') {
          skipRead();
          return true;
        }
        return false;
      case 'G2':
        if (press === 'tap' && now() - beganAt >= HELLO.second) go('G3');
        return true;
      case 'G3':
        if (press === 'tap') go('G4');
        return true;
      case 'G5':
      case 'G9':
      case 'G12':
        return own;
      case 'G8':
        if (press !== 'tap') swiped = true;
        return false;
      case 'G6':
      case 'G8b':
      case 'G10':
        return false;
      case 'G11':
        if (press === 'tap') go('G12');
        return true;
      case 'G13':
        skipKey();
        return true;
      default:
        return true;   // G0, G4, G7, G14
    }
  }

  function pause(): void {
    if (paused) return;
    paused = true;
    clear();
  }

  function resume(): void {
    if (!paused) return;
    paused = false;
    if (lens === 'G0' || lens === 'off') return;
    begin(lens);
    tell();
  }

  // ---- the server's events

  function event(e: ServerEvent): boolean {
    if (lens === 'off') return false;
    if (e.t === 'heard' || e.t === 'catch') heardAt = now();
    // G13, a key being tried: the ready of a session on his own inbox is the answer, and so is its refusal, which the lens
    // does not show as its error card: his own line says it, and the phone says why.
    if (lens === 'G13' && keyAt === 'checking') {
      if (e.t === 'ready' && e.mode === 'account') {
        clear();
        keyIn();
        tell();
      } else if (e.t === 'error' && (e.kind === 'chesly_key' || e.kind === 'chesly_plan' || e.kind === 'chesly_down')) {
        keyOut(e.kind === 'chesly_key' ? 'refused' : e.kind === 'chesly_plan' ? 'plan' : 'down', true);
        return true;
      }
    }
    // A message the wearer asked to answer is the answer to a line of his, not news: it goes where the line's events go.
    if (e.t === 'incoming' && e.asked === true) return !HEARS.has(lens);
    if (e.t === 'incoming') {
      if (lens === 'G7' && !replied && now() - beganAt >= REPLY_AFTER_MS) {
        replied = true;
        return false;
      }
      held.delete(e.person.chat);
      held.set(e.person.chat, e);
      // The server sends a new message only when nothing of the wearer's is under way, and from then on counts it as up,
      // which keeps any whisper off the lens: over the tour's own card it is told the lens is free.
      const c = host.card();
      if (glasses && (c.k === 'tour' || c.k === 'dark')) host.drop();
      return true;
    }
    // G10 teaches one gesture, a tap for her message: the answer comes with no other chat to swipe up to, so its hint
    // says only that, and he can point at it.
    if (lens === 'G9' && e.t === 'answer' && e.quiet !== true && e.person !== null && e.person.others > 0) {
      host.pass({ ...e, person: { ...e.person, others: 0 } });
      return true;
    }
    if (e.t === 'wake') {
      // His name alone wakes him in G3; anywhere else in the tour it is not the moment for who is waiting.
      if (lens === 'G3') go('G4');
      return true;
    }
    if (HEARS.has(lens)) return false;
    if (LINE.has(e.t) || (e.t === 'answer' && e.quiet !== true)) {
      if (e.t === 'catch') host.drop();
      return true;
    }
    return false;
  }

  // ---- the cards the controller puts up

  function seen(c: Card): void {
    if (lens === 'off' || !glasses) return;
    if (c.k === 'error' && ON_AFTER[lens] !== undefined) return gotAway(c.kind === 'off' || c.kind === 'offline' || c.kind === 'busy' || c.kind === 'resting');
    switch (lens) {
      case 'G4b':
        return readStep(c);
      case 'G5':
        if (c.k === 'draft') return go('G6');
        return promptStep(c);
      case 'G9':
        if (c.k === 'answer' && c.person !== null && c.source !== null) return go('G10');
        return promptStep(c);
      case 'G12':
        return lastStep(c);
      case 'G6':
      case 'G8b':
        if (c.k === 'draft' && c.state === 'window') {
          // G8b's box asks for the send: once its two seconds run, it is answered, and the box goes.
          if (lens === 'G8b') hush();
          return home();
        }
        // A send stopped with a swipe: once the draft waits again, where a tap or the wearer's words start it, the box asks again.
        if (lens === 'G8b' && c.k === 'draft' && c.state === 'waiting' && box === null) return say(CORNER.same);
        if (c.k === 'sent') {
          if (lens === 'G6') return go('G7');
          at(SENT_ON_MS, () => go('G9'));
          return;
        }
        if (c.k === 'gone') {
          drops++;
          return say(lens === 'G6' && drops === 1 ? CORNER.again : CORNER.dropped);
        }
        if (c.k === 'failed') return gotAway(false);
        if (c.k === 'dark') return go(lens === 'G6' && drops === 1 ? 'G5' : 'G9');
        return;
      case 'G7':
        if (c.k === 'incoming') {
          lastIncoming = { t: 'incoming', person: c.person, message: c.message, gist: c.gist };
          return go('G8');
        }
        return;
      case 'G8':
        if (c.k === 'incoming') lastIncoming = { t: 'incoming', person: c.person, message: c.message, gist: c.gist };
        if (c.k === 'draft') return go('G8b');
        if (c.k === 'dark') {
          if (swiped || lastIncoming === null) {
            say(CORNER.later);
            at(ON_MS, () => go('G9'));
            return;
          }
          host.pass(lastIncoming);
        }
        return;
      case 'G10':
        if (c.k === 'source') return go('G11');
        if (c.k === 'dark') return go('G12');
        return;
      default:
        return;
    }
  }

  /** G5 and G9: what came up in place of what the step asks for, and the prompt back once it has gone. */
  function promptStep(c: Card): void {
    if (c.k === 'dark') {
      host.put(promptFor(lens));
      say(boxFor(lens));
        return;
    }
    if (c.k === 'tour' || c.k === 'catch') return;
    if (c.k === 'answer' || c.k === 'whisper') say(lens === 'G5' ? CORNER.question : boxFor(lens));
    else if (c.k === 'draft') say(lens === 'G9' ? CORNER.message : boxFor(lens));
    else if (c.k === 'notfound') say(CORNER.notFound);
  }

  /** G4b: each word read is heard; read to the end he is pleased, missed he says so; once the lens is given back, G5. */
  function readStep(c: Card): void {
    if (c.k === 'dark') return go('G5');
    if (c.k !== 'reading') return;
    if (c.state === 'reading') {
      if (c.read > 0) heardAt = now();
      tell();   // the phone marks the words read too
      if (misses > 0 && box !== null && box.lines === CORNER.readMissed && c.read === 0) {
        // The second try has begun: he asks again, and listens.
        say(CORNER.read);
        hearing();
      }
      return;
    }
    if (c.state === 'done') {
      clear();
      say(CORNER.readGot);
      passes(F.sent, POSE_MS, 0, F.sent[1]);
      return;
    }
    // Missed: the second try begins by itself, and the step's help still runs from its start.
    still();
    misses++;
    say(misses === 1 ? CORNER.readMissed : CORNER.readNever);
    frames(F.lost, POSE_MS);
  }

  /** G12: a whisper (or an answer) is the step; once it has gone, the bye. */
  function lastStep(c: Card): void {
    if (c.k === 'whisper' || (c.k === 'answer' && (c.source !== null || c.done === true))) {
      if (!answered) {
        answered = true;
        clear();
        say(CORNER.whisper[host.listen()]);
        whenSettled((x) => x.k === 'whisper' || x.k === 'answer', () => frames(F.idea, POSE_MS));
      }
      return;
    }
    if (c.k === 'dark') {
      if (answered) return go(closing());
      host.put(promptFor('G12'));
      say(boxFor('G12'));
      return;
    }
    if (c.k === 'draft') say(CORNER.message);
  }

  /** An error card: his line, and 3 s later the next step; with no network, or the sample inbox resting, the bye. */
  function gotAway(network: boolean): void {
    clear();
    say(CORNER.away);
    // After G12 comes the step for his own messages, unless the network is why: a key could not be tried.
    const on = ON_AFTER[lens] ?? 'G14';
    const next = network ? 'G14' : on === 'G14' ? closing() : on;
    if (network) net = true;
    at(AWAY_MS, () => {
      if (host.card().k === 'error') host.put({ k: 'dark' });
      go(next);
    });
  }

  // ---- the phone

  function act(): void {
    if (phoneAt !== null) {
      const next = PHONE_NEXT[phoneAt];
      if (next === null) return startGlasses();
      phoneAt = next;
      host.reached?.(next);
      if (next === 'P5') {
        persist('phone');
        if (lens === 'G1') {
          host.put(blank());
          say(CORNER.ready);
        }
      }
      tell();
      return;
    }
    switch (lens) {
      case 'G4b':
        // With the page's microphone off the yellow button turns it on, and Skip is the text button under it.
        if (micWanted()) return host.page?.turnOn();
        return skipRead();
      case 'G3':
      case 'G6':
      case 'G8b':
      case 'G10':
        return tap();
      case 'G5':
      case 'G8':
      case 'G9':
      case 'G12':
        if (lens === 'G12' && answered) return;
        return sayFor(lens);
      case 'G14':
      case 'off':
        glasses = false;
        phoneShown = '';
        host.phone(null);
        return;
      default:
        return;
    }
  }

  function second(): void {
    if (phoneAt !== null) return;
    if (lens === 'G13') skipKey();
    else if (lens === 'G8') feed({ t: 'down' });
    else if (micWanted()) skipRead();
  }

  /**
   * The page's microphone went on or off: the phone's buttons follow. While G4b waits for his reading the wait begins
   * again, so the time the browser took to ask for the microphone is not counted against him.
   */
  function mic(): void {
    if (phoneAt === null && !glasses) return;
    const c = host.card();
    if (lens === 'G4b' && !paused && c.k === 'reading' && c.state === 'reading') {
      clear();
      listenRead();
    }
    tell();
  }

  /** Skip, or End tour: the lens dark at once, the phone page back, and fidget.tour skipped. Once the tour is over, it is Done. */
  function end(): void {
    const onPhone = !glasses;   // skipped from the phone screens
    if (lens === 'off' && glasses) {
      glasses = false;
      phoneShown = '';
      host.phone(null);
      return;
    }
    persist('skipped');
    phoneAt = null;
    glasses = false;
    phoneShown = '';
    host.phone(null);
    if (lens === 'G0') {
      pending = 'end';
      return;
    }
    if (lens === 'off') return;
    clear();
    lens = 'off';
    host.reached?.('off');
    box = null;
    yard = null;
    host.look(null);
    host.put({ k: 'dark' });
    host.touring(false);
    // Skipped from the phone screens: a new message held while they showed goes on to the controller, as with no tour.
    if (onPhone) for (const e of held.values()) host.pass(e);
    held.clear();
  }

  return {
    async start(how) {
      clear();
      lens = 'G0';   // from now on the lens is the splash's: nothing else draws on it
      // A tour started again in the same page (a script's second) keeps nothing of the one before.
      again = false;
      net = false;
      drops = 0;
      swiped = false;
      replied = false;
      answered = false;
      keyAt = 'idle';
      keyWrong = 'none';
      own = false;
      lastIncoming = null;
      held.clear();
      box = null;
      yard = null;
      stored = how === 'stored' && host.keeps ? ((await host.store.get(TOUR_KEY).catch(() => '')) as Stored) : how === 'fresh' ? '' : 'done';
      if (stored !== '' && stored !== 'phone' && stored !== 'done' && stored !== 'skipped') stored = '';
      if (stored === '') phoneAt = 'P0';
      else if (stored === 'phone') phoneAt = 'P5';
      tell();
      await host.splash();
      lens = 'off';
      const asked = pending;
      pending = null;
      if (asked === 'again') return this.again();
      if (asked === 'start') return startGlasses();
      if (asked !== 'end' && phoneAt !== null) return go('G1');
      // No tour: what came during the splash goes on to the controller.
      for (const e of held.values()) host.pass(e);
      held.clear();
    },
    again() {
      if (lens === 'G0') {
        pending = 'again';
        return;
      }
      again = true;
      net = false;
      own = false;
      glasses = true;
      phoneAt = null;
      host.touring(true);
      go('G2');
    },
    input,
    event,
    seen,
    stays(c) {
      return (lens === 'G7' && c.k === 'sent') || (lens === 'G8' && c.k === 'incoming') || (lens === 'G10' && c.k === 'answer');
    },
    act,
    second,
    end,
    mic,
    key: useKey,
    typing() {
      // He is at the key's field: the wait begins again, and what was wrong with the last key is no longer said.
      if (lens !== 'G13' || keyAt !== 'idle') return;
      keyWrong = 'none';
      if (!paused) waitForKey();
      tell();
    },
    setListen(mode) {
      host.setListen(mode);
      tell();
    },
    setVoices(mode) {
      host.setVoices(mode);
      tell();
    },
    step: () => lens,
    phoneStep: () => phoneAt,
  };
}
