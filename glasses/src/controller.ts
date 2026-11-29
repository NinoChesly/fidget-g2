// The controller: turns the server's events and the wearer's input into cards, and owns the
// two seconds before a send. A message is sent only by this sequence: a tap on a waiting draft
// whose words are all shown, or the wearer's own "send it" for that draft (the server's `sendit`
// with its id), two seconds in which a swipe or any change of card stops it, then one `send`.
// Nothing else in this file writes `send`. A whisper (an answer nobody asked for)
// shows only on a dark lens or over another whisper; over anything else its events change nothing.

import { DRAFT_LENS_MS, LIFE_MS, READ, pledgesOf, readMs as readFor, whisperMs, type Person, type Pledge, type ServerEvent, type Source } from '@fidget/shared';
import type { Bubble } from '@fidget/shared';
import type { Clock } from './clock';
import type { Hearing } from './ears';
import type { PhoneState, PhoneStatus } from './phone';
import type { Hello, Session } from './session';
import { MENU, type Arrive, type Card, type Input, type Reply, type TrailEntry, type Used } from './types';
import { firstName, laterFrom, nineTomorrow } from './words';

export const WINDOW_MS = 2000;
// A window whose end comes this much later than its two seconds (a page whose timers stalled) is not sent: it stops.
// A hidden page may run its timers only once a second, so up to a second late is ordinary; the rest is margin.
export const WINDOW_LATE_MS = 1500;
export const HOLD_END_MS = 350;      // the end of a hold is sent this long after the release, so the last word's audio arrives first

const HUSHED_MS = 1200;              // a hushed whisper's quiet line, before the lens goes dark
const LAST_LINE_MS = 1200;           // a promise's last line (forgotten, done, later) stands this long before the lens goes dark
const PLEDGES_MOST = 50;             // the open promises the phone keeps; the oldest with no time gives way
const DUE_QUIET_MS = 2000;           // a promise that is due comes once the lens has been dark this long
const SAMPLE_CHAT = 's_';            // the sample inbox's chats are named so; no chat of a real inbox is
const PLAYED_MS = 15_000;            // a promise heard in the talk this long after a line of the played conversation came from it
const START_QUIET_MS = 5000;         // and one that fell due while the app was closed, this long
const HUSH_MS = 5 * 60_000;          // a hush lasts this long, and a new session is told again while it does
const CATCH_AFTER_EVENT_MS = 8000;   // a catch, after the last server event for it
const CATCH_QUIET_MS = 2500;         // a catch no server event has reached, after it was shown or the hold ended
const WRITING_QUIET_MS = 8000;       // a draft or an answer being written, after its last words
const NOW_QUIET_MS = 8000;           // the home card's bars, when no words have come since the tap
const STOPPED_MS = 1500;             // a stopped draft waits again after this
const RESULT_MS = 12_000;            // a send with no result after this is not sure
const OFFLINE_AFTER_MS = 3000;
const NOHEAR_MS = 30_000;
const SPEECH_AFTER_HOLD_MS = 5000;   // a speech error is shown this long after a hold ended
// "Was that you?" stays this long with no answer, then answers no for itself: a little before the server gives up at eight seconds.
export const WHOSE_LENS_MS = 7500;
// A question with no draft on the lens to stand under never lights the lens by itself: it is held unseen this long, and a tap on the
// dark lens brings it up. With no tap it is a no, and nobody saw it.
export const WHOSE_HOLD_MS = 15_000;

const NOT_FOUND = 'not found.';
const NOW_SAID = 'Who is waiting on me?';            // what a tap on a dark lens asks, as today's trail shows it
const NOBODY = 'Nobody is waiting on you.';          // the answer to it that today's trail leaves out
const TRAIL_MOST = 40;
// The last drafts the lens keeps word of: the line each came with, for one the server brings back after others took its place, and
// those it said were not sent, for one the server says lapsed after the lens let it go.
const DRAFTS_SAID = 8;
const TRAIL_KINDS: ReadonlySet<string> = new Set<TrailEntry['kind']>(['sent', 'answer', 'whisper', 'dropped', 'notfound', 'incoming', 'pledge']);

type Draft = Extract<Card, { k: 'draft' }>;
type Whose = Extract<Card, { k: 'whose' }>;
type Home = Extract<Card, { k: 'home' }>;
type Today = Extract<Card, { k: 'today' }>;
type Whisper = Extract<Card, { k: 'whisper' }>;
type Heard = Extract<Card, { k: 'pledge' }>;
type Due = Extract<Card, { k: 'due' }>;
type Reading = Extract<Card, { k: 'answer' | 'source' | 'incoming' }> | Home | Today | Due;
type Picked = string[] | 'all';
type Press = 'tap' | 'up' | 'down';
type Listen = 'always' | 'hold';

/** The events of a line of the wearer's, and a new session: a whisper's own words, answer and dismiss can no longer follow them. */
const LINE_EVENTS: ReadonlySet<string> = new Set<ServerEvent['t']>(['ready', 'catch', 'heard', 'person', 'step', 'draft', 'notfound', 'wake']);

/**
 * What a draft shows besides its words, and its last card keeps so it does not blink: the messages it answers, and where its facts
 * came from. came: their message is the new one the card before showed, kept alone above the words (a draft's own, never its last card's).
 */
interface Above { answers?: Bubble; more?: Bubble[]; tall?: true; uses?: Used[]; came?: true }

/** Input that script mode takes only from the script. */
export const SCRIPTED: ReadonlySet<Input['t']> = new Set(['tap', 'double', 'up', 'down', 'hold', 'menu']);

export interface ControllerDeps {
  set: (card: Card) => void; settled: () => boolean; redraw: () => void;      // the stage; redraw is the renderer's reset() followed by the stage's redraw()
  restyle: () => void;                                                         // the card again for new menu names and a new state line, with no new page
  hold: (on: boolean) => void;                                                 // a finger is down or up: told before the card a hold brings
  session: Pick<Session, 'send' | 'reconnect'>;
  hear: (state: Hearing) => void;                                              // the ears
  store: { get(key: string): Promise<string>; set(key: string, value: string): Promise<void> };
  clock: Clock; today: () => string; zone: string;                             // today: 'YYYY-MM-DD' in the device's zone
  exit: () => void; phone: (state: PhoneState) => void; scripted: boolean;   // scripted: a script plays, so the sample inbox is used and nothing of the wearer's is read or stored
  fits?: (text: string) => boolean;                                            // whether the lens shows a draft whole; every draft fits without it
  onLens?: (card: Extract<Card, { k: 'source' }>) => string[];                 // the words of a message view's cards as the lens shows them; every message whole without it
  stays?: (card: Card) => boolean;                                             // the tour still wants this card up: its time does not run out while it does
  free?: () => boolean;                                                        // the lens is the app's: false while the splash or the tour's own steps are on it; always, when left out
  arrive?: Arrive;                                                             // a script's one more new message on the sample inbox, asked for in the hello until it has come
}

export interface Controller {
  start(): Promise<void>;                            // reads fidget.key, fidget.listen and the rest; resolves once the stored values are read (the lens's splash is the tour's)
  event(e: ServerEvent): void; link(up: boolean): void; micOk(ok: boolean): void;
  input(i: Input, from?: 'glasses' | 'script' | 'tour'): void;   // the tour's own gestures (its help, the phone's buttons) count as the wearer's, even while a script plays
  say(text: string, who?: 'self' | 'other', played?: boolean): boolean;   // a typed line spoken to him; with who, a line heard in that voice; played: a line of the phone's played conversation; false when the link could not take it
  setKey(key: string | null): Promise<void>; setListen(mode: Listen): Promise<void>; setRecord(off: boolean): void;
  setVoices(mode: 'all' | 'mine'): Promise<void>;    // whose voices Fidget may hear, from the phone page; stored as fidget.voices
  donePledge(id: string): void;                       // a promise is ticked off, from the phone page: it leaves the list, the phone and the server's memory
  setPicked(picked: Picked): void;                   // whose new messages may come to the lens, from the phone page
  clearTrail(): void;                                // today's trail is emptied, from the phone page
  hello(): Hello; at(): { listen: Listen; record: boolean }; card(): Card;
  shown(): void;                                     // the lens shows the card that is up whole: its time to read, or the window's two seconds, run from here
  put(card: Card): void;                             // the tour's own card on the lens, or the dark lens it wants
  tour(on: boolean): void;                           // the tour runs: the sample inbox and the whole conversation, nothing kept or counted; then back as the wearer chose
  keyed(): boolean;                                  // a Chesly key is kept, whatever inbox the session is on now
  // The tour's last step tries a key: the tour's own session ends for one on the wearer's inbox with it. null: it did not work,
  // and the tour's session on the sample inbox is back.
  tourKey(key: string | null): Promise<void>;
  reschedule(): void;                                // what the tour wants up has changed: the card's time runs again
  keep(): void;                                      // the tour still holds the card about someone up: the server keeps them on the lens
  online(): boolean;                                 // the link to the server is up
}

/** Today's trail as stored: the entries it can read, at most 40. */
function trailOf(stored: string): TrailEntry[] {
  let value: unknown;
  try {
    value = JSON.parse(stored);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  const text = (x: unknown): x is string => typeof x === 'string';
  const orNull = (x: unknown): x is string | null => x === null || typeof x === 'string';
  return value.filter((e): e is TrailEntry => typeof e === 'object' && e !== null
    && text(e.at) && text(e.said) && orNull(e.who) && orNull(e.net) && text(e.text) && TRAIL_KINDS.has(e.kind)).slice(0, TRAIL_MOST);
}

/** Whether an answer's words are still coming. */
function writing(c: Extract<Card, { k: 'answer' }>): boolean {
  return c.source === null && c.done !== true;
}

/** Who the wearer picked, as stored: 'all', or a list of chat ids; null for anything else. */
function pickedOf(stored: string): Picked | null {
  let value: unknown;
  try {
    value = JSON.parse(stored);
  } catch {
    return null;
  }
  if (value === 'all') return 'all';
  return Array.isArray(value) && value.every((id) => typeof id === 'string') ? value : null;
}

/** The promises the phone stored: an empty list for anything that is not one. */
function storedPledgesOf(stored: string): Pledge[] {
  try {
    return pledgesOf(JSON.parse(stored)) ?? [];
  } catch {
    return [];
  }
}

/** The ids stored as a JSON list of strings; an empty list for anything else. */
function idsOf(stored: string): string[] {
  try {
    const value: unknown = JSON.parse(stored);
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function createController(deps: ControllerDeps): Controller {
  const { clock, session, store } = deps;
  const keeps = !deps.scripted;   // the wearer's key, picks and trail are read and stored only when no script plays

  let card: Card = { k: 'dark' };

  // What the controller remembers besides the card.
  let linkUp = false;
  let ready = false;
  let key = '';
  let mode: 'sample' | 'account' = 'sample';
  let listen: Listen = 'always';
  let voices: 'all' | 'mine' = 'all';   // whose voices Fidget may hear
  let pledges: Pledge[] = [];           // the open promises, kept on the phone as fidget.pledges
  // Promises from the phone's played conversation: shown on the lens and the phone page as any, but a demonstration,
  // so stored nowhere, told to no server, kept out of the trail and never brought back when due.
  const played = new Set<string>();
  let playedUntil = -Infinity;          // a promise heard in the talk before then came from a played line
  let record = false;                   // off the record
  let held = false;
  let holdEndedAt = -Infinity;
  let front = true;
  let worn = true;
  let said = '';                        // the heard text of the latest catch
  const draftSaid = new Map<string, string>();   // the heard text each of the last few drafts came with, by id, for when it comes back
  const unsentSaid: string[] = [];      // the last few drafts the lens said were not sent, by id: it says so once for each
  let again = false;                    // `other` was written; the next catch shows what was said
  // The send written and its draft; taken: the server said it is sending it.
  let flight: { id: string; person: Person; text: string; at: number; said: string; end: Above; taken: boolean } | null = null;
  let arriveCame = false;               // the script's one more new message has come: the next hello no longer asks for it
  let nowOpen = false;                  // `now` was written and its answer has not come
  let nowCaught = false;                // the `now` line's own catch has come; any catch after it is another line's
  let homeCard: Home | null = null;     // the home card as it was last, to come back to from today's trail
  let arrived = false;                  // the sample inbox has brought a new message: a new socket does not bring its first one again
  // The whisper whose events are still coming: up on the lens, kept by a tap (an answer being written), or gone
  // (not shown, hushed, cleared or replaced), whose words, answer and dismiss then change nothing.
  let whisperFlow: 'up' | 'kept' | 'gone' | null = null;
  let whisperFrom: { person: Person | null; source: Source | null } = { person: null, source: null };   // what a whole whisper's answer came from
  let keptText: string | null = null;   // the words of a whisper kept with a tap, while its answer card is up: a newer whisper may take its place
  let hushedUntil = -Infinity;          // no whispers until then: a new session is told again
  let touring = false;                  // the tour runs: on the sample inbox, its session hearing the whole conversation, keeping and counting nothing
  // The promise whose words are still coming: up on the lens, kept with no card (another card is up), or swiped away
  // before it came, which keeps it from being kept at all.
  let pledgeFlow: 'up' | 'unseen' | 'forgotten' | null = null;
  let pledgeSaid = '';                  // the line the latest promise was heard in
  let pledgeKept = false;               // the promise card that is up was tapped: it stays for its time to read
  let asked: string[] = [];             // the open promises he was asked to remember, by id, kept on the phone as fidget.asked
  let startedAt = 0;                    // a promise due before this fell due while the app was closed
  let darkAt = 0;                       // when the lens last went dark, or became the app's again
  let nudge: { id: string; chat: string; draft: string | null } | null = null;   // a nudge written, and the draft it brought
  // The new message's card the reply he suggests for it turned into, and when its time to read began: it comes back when that
  // reply comes to nothing.
  let cameFrom: { card: Extract<Card, { k: 'incoming' }>; readAt: number | null } | null = null;
  // "Was that you?": when the question that is up was put on the lens, and the last one the wearer (or its time) answered.
  let whoseAt = 0;
  let toldWhose: string | null = null;
  let heldWhose: { e: Extract<ServerEvent, { t: 'whose' }>; cancel: () => void } | null = null;   // a question held unseen

  // What the phone page shows.
  let offline = false;                  // the link has been down for 3 seconds
  let paused = false;                   // the sample inbox is resting
  let busy = false;                     // the server refused a session: too many people on this network use it
  let resting = false;                  // the server rests: a provider refused its key or its balance
  let notSetup = false;
  let micRefused = false;
  let nohearUntil = -Infinity;
  let keyProblem: PhoneState['keyProblem'] = 'none';
  let people: PhoneState['people'] = [];
  let picked: Picked | null = null;     // what the wearer picked; null leaves it to the server
  let everyone = false;                 // every direct chat may reach the lens
  let trail: TrailEntry[] = [];         // today's, newest first
  const trailed = new Set<string>();    // their messages that came on a draft and were kept in the trail, by chat, time and words
  let trailDay = '';                    // the day the trail is for
  let trailMarked = '';                 // the day fidget.trail names, whose trail is removed on another day

  // Today's sends.
  let sentDay = '';
  let sentCount = 0;

  // When things happened on the card that is up.
  let shownAt = 0;
  let catchEventAt: number | null = null;   // the last server event for the catch; null when none reached it
  let wordsAt = 0;                          // the last words for a draft or an answer being written
  let draftAt = 0;                          // when the draft that is up was first shown: its draft event, less its age
  let windowAt: number | null = null;       // when the window's line had landed on the glass; its two seconds run from here
  let stoppedAt = 0;
  let readAt: number | null = null;         // when the lens had shown an answer or a message view whole; its time to read runs from here

  let cancelLife: (() => void) | null = null;
  let cancelOffline: (() => void) | null = null;
  let cancelHoldEnd: (() => void) | null = null;
  let cancelNohear: (() => void) | null = null;
  let cancelDue: (() => void) | null = null;   // the one timer for the promises: the nearest time, or the next look at a quiet lens

  let lastHearing = '';
  let lastPhone = '';

  // ---- what the ears and the phone page are told

  function status(): PhoneStatus {
    if (offline) return 'offline';
    if (busy) return 'busy';
    if (paused) return 'paused';
    if (resting) return 'resting';
    if (notSetup) return 'notsetup';
    if (!ready) return 'starting';   // no session on the link has said ready: nothing hears him until one does
    if (micRefused) return 'nomic';
    if (clock.now() < nohearUntil) return 'nohear';
    if (record) return 'offrecord';
    if (listen === 'hold') return 'hold';
    return 'listening';
  }

  function changed(): void {
    const hearing: Hearing = { listen, held, record, front, worn, ready, voices };
    const h = JSON.stringify(hearing);
    if (h !== lastHearing) {
      lastHearing = h;
      deps.hear(hearing);
    }
    const phone: PhoneState = { status: status(), mode, listen, voices, record, keyProblem, people, everyone, trail, scripted: deps.scripted, pledges };
    const p = JSON.stringify(phone);
    if (p !== lastPhone) {
      lastPhone = p;
      deps.phone(phone);
    }
  }

  // ---- cards

  /** Puts a card up. `keepRead`: the same answer or message view, leaving or back to full, whose time to read is set by the caller. */
  function show(next: Card, keepRead = false): void {
    if (next.k === 'dark' && card.k === 'dark') return;
    // A change of card that takes "Was that you?" off the lens answers it no: only a tap says yes.
    const asking = questionOf(card);
    if (asking !== null && asking !== toldWhose && questionOf(next) !== asking) tellWhose(asking, false);
    // Anything that lights the lens while a question is held unseen takes its place: it is a no.
    if (heldWhose !== null && next.k !== 'dark') dropHeld(true);
    if (questionOf(next) !== null && questionOf(next) !== asking) whoseAt = clock.now();
    if (!keepRead) {
      readAt = null;
      ends(next, card);
    }
    if (next.k === 'home') homeCard = next.leaving === true ? { k: 'home', text: next.text, state: next.state } : next;
    if (whisperFlow === 'up' && next.k !== 'whisper') whisperFlow = 'gone';
    if (pledgeFlow === 'up' && next.k !== 'pledge') pledgeFlow = 'unseen';   // its promise is still kept, with no card
    if (next.k !== 'answer' || next.text !== keptText) keptText = null;
    if (next.k === 'dark') darkAt = clock.now();
    card = next;
    shownAt = clock.now();
    deps.set(next);
    schedule();
    armDue();
  }

  function dark(): void {
    show({ k: 'dark' });
  }

  /** The end of a card's life: dark, or the offline error when the link has been down for a while. */
  function expire(): void {
    if (offline) show({ k: 'error', kind: 'offline' });
    else dark();
  }

  function freshCatch(kind: 'tell' | 'ask' | null, heard: string, fromServer: boolean): void {
    catchEventAt = fromServer ? clock.now() : null;
    // Over a new message the line most likely answers its sender (the server has put them on the lens): the catch
    // names them from its first write, until the server says who. A question may be about anyone, so it names nobody.
    // A line that comes while his own answer is up is most likely for him again: it keeps his title until it says where
    // it looks. Under a held finger the first answer is Listening, whatever is up.
    const c = card;
    const own = !held && kind !== 'tell' && ((c.k === 'answer' && c.person === null) || (c.k === 'catch' && c.person === null && (c.step === 'thinking' || c.asked === true)));
    // A line that may answer the message on the lens (a new one, or the one a draft answers) keeps it above the words.
    const reply = kind === 'ask' ? undefined : replyOf(c);
    const answering = reply === undefined ? {} : { reply };
    if (c.k === 'incoming' && kind !== 'ask') show({ k: 'catch', kind, heard, person: c.person, step: null, guess: true, ...answering });
    else show({ k: 'catch', kind, heard, person: null, step: null, ...(own ? { asked: true as const } : {}), ...answering });
  }

  /** The messages of theirs that a card shows as the ones a line answers, and whose chat they are in. */
  function replyOf(c: Card): Reply | undefined {
    // A new message's card: its message stays alone above the words, keeping its lines when the card is laid out as the reply look.
    if (c.k === 'incoming') return { chat: c.person.chat, message: c.message, ...(tallOn(c) ? { tall: true as const } : { came: true as const }) };
    if (c.k === 'draft' && (c.answers !== undefined || c.newer !== undefined)) {
      // Their messages above it, newest last: one that came after it is the likeliest to be answered.
      const shown = endOf(c);
      const alone = c.newer === undefined;
      return {
        chat: c.person.chat, message: shown.answers!, ...(shown.more === undefined ? {} : { more: shown.more }), ...(alone && c.tall === true ? { tall: true as const } : {}),
        ...(alone && c.came === true ? { came: true as const } : {}), ...(alone ? {} : { newer: c.newer }),
      };
    }
    if (c.k === 'catch') return c.reply;
    return undefined;
  }

  /** Whether a new message's card is laid out as the reply look's: a short one a reply may come under, outside the tour. */
  function tallOn(c: Extract<Card, { k: 'incoming' }>): boolean {
    return c.suggest === true && c.gist === null;
  }

  /**
   * What a draft's last card keeps of it, to spread into that card: their messages above it, the ones it answers and then those
   * that came after it was written (the newest last), and where its facts came from.
   */
  function endOf(d: Above & { newer?: Bubble[] }): Above {
    const all = [...(d.more ?? []), ...(d.answers === undefined ? [] : [d.answers]), ...(d.newer ?? [])];
    const newest = all.at(-1);
    return {
      ...(newest === undefined ? {} : { answers: newest }),
      ...(all.length < 2 ? {} : { more: all.slice(0, -1) }),
      ...(d.tall === true ? { tall: true as const } : {}),
      ...(d.uses === undefined || d.uses.length === 0 ? {} : { uses: d.uses }),
    };
  }

  /**
   * What the draft a catch turns into shows above its words: the messages on the catch, when they are in that person's chat. Those
   * that came after the draft the catch was taken from was written stay apart from the ones it answers (newerOn), as on that draft.
   */
  function catchAbove(c: Extract<Card, { k: 'catch' }>, person: Person): Above {
    const r = c.reply;
    if (r === undefined || r.chat !== person.chat) return {};
    const newer = r.newer ?? [];
    if (newer.length > 0) {
      const named = [...(r.more ?? []), r.message].filter((m) => !newer.some((n) => same(n, m)));
      return endOf({ answers: named.at(-1), more: named.slice(0, -1) });
    }
    return { ...endOf({ answers: r.message, more: r.more, tall: r.tall }), ...(r.came === true ? { came: true as const } : {}) };
  }

  /**
   * Their messages on a catch, or on a draft being written, that came after the draft the catch was taken from was written: a draft
   * written in its place shows them above it, after the ones it answers, until the server names them as answered.
   */
  function newerOn(c: Card, person: Person): Bubble[] {
    if (c.k === 'catch') return c.reply !== undefined && c.reply.chat === person.chat ? c.reply.newer ?? [] : [];
    return c.k === 'draft' && c.state === 'writing' && c.person.chat === person.chat ? c.newer ?? [] : [];
  }

  /** The messages the server names on a catch, then those of `newer` it does not name (the newest last), marked as such. */
  function staying(reply: Reply, newer: Bubble[]): Reply {
    const named = [...(reply.more ?? []), reply.message];
    const left = newer.filter((n) => !named.some((m) => same(m, n)));
    if (left.length === 0) return reply;
    const all = [...named, ...left];
    return { chat: reply.chat, message: all[all.length - 1], more: all.slice(0, -1), newer: left };
  }

  /** Those of `newer` that are none of these messages, as a draft card's field. */
  function newerBut(newer: Bubble[], named: Bubble[]): { newer?: Bubble[] } {
    const left = newer.filter((n) => !named.some((m) => same(m, n)));
    return left.length === 0 ? {} : { newer: left };
  }

  /**
   * Two messages are the same one on the lens: theirs, with the same words. A new message and the chat's copy of it may
   * write its time or its sender's name differently (an account's live event against its chat), and the card shows the words.
   */
  function same(a: Bubble, b: Bubble): boolean {
    const words = (x: Bubble) => x.text.replace(/\s+/gu, ' ').trim();
    return a.mine === b.mine && words(a) === words(b);
  }

  /** How long the wearer has to read an answer, a message view or the home card: 6 s and 60 ms for each character of its words on the lens, from 8 to 25 s. */
  function readMs(c: Reading): number {
    return readFor(c.k === 'today' ? [c.entry?.said ?? '', c.entry?.text ?? ''] : c.k === 'incoming' ? [c.message.text, c.gist ?? ''] : c.k === 'due' ? [c.pledge.text] : c.k === 'answer' || c.k === 'home' ? [c.text] : deps.onLens?.(c) ?? (c.source.thread.length > 0 ? c.source.thread.map((b) => b.text) : [c.source.text]));
  }

  /** The end of a time to read: first the card shows it is leaving, then the lens goes dark. Nothing runs before the lens has shown it whole. */
  function reading(c: Reading): { at: number; run: () => void } | null {
    if (readAt === null) return null;
    const end = readAt + readMs(c);
    if (c.leaving === true) return { at: end, run: c.k === 'due' ? () => laterDue(c, false) : expire };
    return { at: end - READ.leaving, run: () => show({ ...c, leaving: true }, true) };
  }

  /** The same card at full, its time to read starting now. */
  function keep(c: Reading): void {
    readAt = clock.now();
    const full = { ...c };
    delete full.leaving;
    show(full, true);
    stillAbout(full);
  }

  /** A card about someone stays up longer: the server keeps them on the lens, so a spoken answer still goes to them. */
  function stillAbout(c: Card): void {
    if (c.k === 'incoming' || c.k === 'source' || (c.k === 'answer' && c.person !== null)) session.send({ t: 'keep' });
  }

  /** Whether a card waits for the lens to show it whole before its time to read runs. */
  function isRead(c: Card): c is Reading {
    if (c.k === 'answer') return !writing(c);
    if (c.k === 'home') return c.state === 'done' || c.state === 'none';
    if (c.k === 'due') return c.state === 'up';
    return c.k === 'source' || c.k === 'incoming' || c.k === 'today';
  }

  /** The next thing that happens to the card that is up, by the clock. */
  function due(): { at: number; run: () => void } | null {
    const c = card;
    if (deps.stays?.(c) === true) return null;
    switch (c.k) {
      case 'dark':
      case 'tour':
      case 'reading':
        return null;
      case 'catch': {
        if (held) return null;
        const quiet = Math.max(shownAt, holdEndedAt) + CATCH_QUIET_MS;
        const at = catchEventAt === null ? quiet : Math.max(catchEventAt + CATCH_AFTER_EVENT_MS, holdEndedAt + CATCH_QUIET_MS);
        return { at, run: expire };
      }
      case 'draft': {
        const expired = { at: draftAt + DRAFT_LENS_MS, run: () => show({ k: 'gone', text: c.text, why: 'expired', person: c.person, ...endOf(c) }) };
        switch (c.state) {
          case 'writing':
            return { at: wordsAt + WRITING_QUIET_MS, run: expire };
          case 'waiting': {
            if (c.whose === undefined) return expired;
            // With no answer, the question answers no for itself, as a swipe does.
            const unanswered = { at: whoseAt + WHOSE_LENS_MS, run: () => pressDraft(c, 'down') };
            return unanswered.at < expired.at ? unanswered : expired;
          }
          case 'stopped': {
            const back = { at: stoppedAt + STOPPED_MS, run: () => show({ ...c, state: 'waiting' }) };
            return back.at < expired.at ? back : expired;
          }
          case 'window':
            // Until the lens shows that it is sending, the two seconds have not begun.
            return windowAt === null ? expired : { at: windowAt + WINDOW_MS, run: () => windowEnds(c) };
          case 'sending':
            return flight === null ? null : { at: flight.at + RESULT_MS, run: () => notSure(c) };
        }
      }
      case 'answer':
        if (writing(c)) return { at: wordsAt + WRITING_QUIET_MS, run: expire };
        return reading(c);
      case 'source':
      case 'incoming':
      case 'today':
        return reading(c);
      case 'due':
        return c.state === 'up' ? reading(c) : { at: shownAt + LAST_LINE_MS, run: dark };
      case 'home':
        if (c.state === 'waiting') return { at: wordsAt + NOW_QUIET_MS, run: () => show({ ...c, state: 'none' }) };
        if (c.state === 'writing') return { at: wordsAt + WRITING_QUIET_MS, run: expire };
        return reading(c);
      case 'pledge':
        if (c.state === 'writing') return { at: wordsAt + WRITING_QUIET_MS, run: expire };
        if (c.state === 'forgotten') return { at: shownAt + LAST_LINE_MS, run: dark };
        // It stays as a whisper stays; tapped, or asked for, for an answer's time to read.
        return readAt === null ? null : { at: readAt + (pledgeKept || c.asked ? readFor([c.text]) : whisperMs(c.text)), run: expire };
      case 'whisper':
        if (c.state === 'writing') return { at: wordsAt + WRITING_QUIET_MS, run: expire };
        if (c.state === 'hushed') return { at: shownAt + HUSHED_MS, run: dark };
        return readAt === null ? null : { at: readAt + whisperMs(c.text), run: expire };
      case 'error':
        if (c.kind === 'offline' || c.kind === 'busy') return null;
        return { at: shownAt + LIFE_MS.error, run: expire };
      case 'whose':
        return { at: whoseAt + WHOSE_LENS_MS, run: () => pressWhose(c, 'down') };
      default:
        return { at: shownAt + LIFE_MS[c.k], run: expire };
    }
  }

  /** One timer for the card that is up. Any change of card cancels it, the window's included. */
  function schedule(): void {
    cancelLife?.();
    cancelLife = null;
    const next = due();
    if (next === null) return;
    const mine = card;
    cancelLife = clock.after(next.at - clock.now(), () => {
      cancelLife = null;
      if (card === mine) next.run();
    });
  }

  // ---- today's trail

  /** Keeps an exchange that ended, newest first, for the day. A new day starts a fresh trail and removes the old one. */
  function keepTrail(kind: TrailEntry['kind'], saidText: string, person: Person | null, text: string): void {
    if (touring) return;   // the tour's exchanges are a demonstration, not the wearer's day
    const day = deps.today();
    if (day !== trailDay) {
      if (trailDay !== '' && keeps) void store.set(`fidget.trail.${trailDay}`, '');
      trail = [];
      trailDay = day;
    }
    if (trailMarked !== day && keeps) {
      trailMarked = day;
      void store.set('fidget.trail', day);
    }
    const entry: TrailEntry = {
      at: new Date(clock.now()).toISOString(), said: saidText.replace(/\s+/g, ' ').trim(),
      who: person?.name ?? null, net: person?.network ?? null, text, kind,
    };
    trail = [entry, ...trail].slice(0, TRAIL_MOST);
    if (keeps) void store.set(`fidget.trail.${day}`, JSON.stringify(trail));
    changed();
  }

  /** The exchanges a card ends, other than sends and answers, which are kept where they come. `before` is the card it replaces. */
  function ends(next: Card, before: Card): void {
    switch (next.k) {
      case 'gone': {
        if (next.why === 'lapsed') return;   // kept as it came, whether or not the lens showed it
        const p = next.person;
        if (next.why === 'declined') return keepTrail('dropped', said, p, "Can't write that.");
        if (before.k === 'draft' && p !== null) {
          unsentOnce(before.id);
          return keepTrail('dropped', said, p, `Not sent to ${firstName(p.name)}: ${next.text}`);
        }
        return keepTrail('dropped', said, p, 'Scratched. Nothing was sent.');
      }
      case 'notfound':
        return keepTrail('notfound', said, next.person, next.person !== null ? `Nothing about that from ${firstName(next.person.name)}.`
          : next.name === undefined ? "I didn't catch who." : `No ${next.name} in your chats.`);
      case 'incoming':
        // One the wearer asked to answer is not news: it is already in the chat, and the exchange is kept when it ends.
        if (next.asked === true) return;
        return keepTrail('incoming', '', next.person, `${firstName(next.person.name)}: ${next.message.text}`);
      default:
        return;
    }
  }

  /** Marks a draft as said not sent, for the last DRAFTS_SAID of them; false when the lens had said so already. */
  function unsentOnce(id: string | null): boolean {
    if (id === null) return true;
    if (unsentSaid.includes(id)) return false;
    unsentSaid.push(id);
    if (unsentSaid.length > DRAFTS_SAID) unsentSaid.shift();
    return true;
  }

  /** Their messages that came after a draft was written come on that draft, never on a card of their own: today keeps each once, as a new message's. */
  function cameOn(person: Person, newer: Bubble[]): void {
    for (const m of newer) {
      const key = `${person.chat}\n${m.at}\n${m.text}`;
      if (trailed.has(key)) continue;
      trailed.add(key);
      keepTrail('incoming', '', person, `${firstName(person.name)}: ${m.text}`);
    }
  }

  /** A send that did not surely go: not sent when the server is certain, maybe sent when it is not. */
  function unsent(person: Person, text: string, certain: boolean, saidText: string, end: Above = {}): void {
    const first = firstName(person.name);
    if (certain) keepTrail('dropped', saidText, person, `Not sent to ${first}: ${text}`);
    else keepTrail('sent', saidText, person, `Maybe sent to ${first}: ${text}`);
    show({ k: 'failed', person, text, certain, ...endOf(end) });
  }

  function clearTrail(): void {
    trail = [];
    if (trailDay !== '' && keeps) void store.set(`fidget.trail.${trailDay}`, '');
    changed();
    if (card.k === 'today') showToday(0);
  }

  /** The i-th exchange of today's trail, counted in the order they happened; the newest is the last. */
  function showToday(i: number): void {
    const n = trail.length;
    if (n === 0) return show({ k: 'today', entry: null, i: 0, n: 0 });
    const at = Math.min(n, Math.max(1, i));
    show({ k: 'today', entry: trail[n - at], i: at, n });
  }

  function pressToday(c: Today, p: Press): void {
    if (p === 'tap') {
      if (c.leaving === true) return keep(c);
      closeNow();
      return dark();
    }
    if (p === 'up') {
      if (c.i > 1) showToday(c.i - 1);
      return;
    }
    if (c.i < c.n) return showToday(c.i + 1);
    show(homeCard ?? { k: 'home', text: '', state: 'none' });
  }

  // ---- the send

  function windowEnds(d: Draft): void {
    if (card !== d || d.state !== 'window' || d.id === null) return;
    if (windowAt !== null && clock.now() > windowAt + WINDOW_MS + WINDOW_LATE_MS) return stopWindow();
    if (!session.send({ t: 'send', draft: d.id })) {
      show({ ...d, state: 'waiting' });
      return;
    }
    flight = { id: d.id, person: d.person, text: d.text, at: clock.now(), said, end: endOf(d), taken: false };
    show({ ...d, state: 'sending' });
  }

  function notSure(d: Draft): void {
    const saidText = flight?.said ?? said;
    flight = null;
    unsent(d.person, d.text, false, saidText, d);
  }

  function sent(e: Extract<ServerEvent, { t: 'sent' }>): void {
    if (flight === null || e.id !== flight.id) return;
    const f = flight;
    flight = null;
    const day = deps.today();
    if (day !== sentDay) {
      sentDay = day;
      sentCount = 0;
    }
    if (!e.sample) {
      sentCount++;
      void store.set(`fidget.sent.${day}`, String(sentCount));
    }
    keepTrail('sent', f.said, f.person, `Sent to ${firstName(f.person.name)}: ${f.text}`);
    // A nudge that went: the promise comes back at 09:00 tomorrow.
    if (nudge !== null && nudge.draft === e.id) {
      moveDue(nudge.id, nineTomorrow(clock.now(), deps.zone));
      nudge = null;
    }
    show({ k: 'sent', person: f.person, text: f.text, at: e.at, sample: e.sample, count: sentCount, ...f.end });
  }

  function failed(e: Extract<ServerEvent, { t: 'failed' }>): void {
    if (flight === null || e.id !== flight.id) return;
    const f = flight;
    flight = null;
    unsent(f.person, f.text, e.certain, f.said, f.end);
  }

  // ---- server events

  function catchEvent(kind: 'tell' | 'ask' | null): void {
    // The line `now` asked for is the home card's own: its one catch, an ask, leaves the card be, and its words are typed
    // in place of the bars. Any other catch is another line, which takes over the `now` line on the server.
    if (kind === 'ask' && nowOpen && !nowCaught && (card.k === 'home' || card.k === 'today')) {
      nowCaught = true;
      return;
    }
    nowOpen = false;
    if (kind === null) {
      said = '';
      freshCatch(null, '', true);
      return;
    }
    const c = card;
    if (c.k === 'catch' && c.kind === null) {
      catchEventAt = clock.now();
      // A question answers no message: the one on the catch leaves it.
      const { reply: _reply, ...unanswering } = c;
      if (kind === 'ask' && c.guess === true) show({ k: 'catch', kind, heard: c.heard, person: null, step: c.step });
      else show(kind === 'ask' ? { ...unanswering, kind } : { ...c, kind });
      return;
    }
    const heard = again ? said : '';
    again = false;
    freshCatch(kind, heard, true);
  }

  /** A server event for the catch that is up: its card with the change, or nothing without one. */
  function onCatch(change: (c: Extract<Card, { k: 'catch' }>) => Card): void {
    const c = card;
    if (c.k !== 'catch') return;
    catchEventAt = clock.now();
    show(change(c));
  }

  function words(text: string): void {
    const c = card;
    if (nowOpen && (c.k === 'home' || c.k === 'today')) {
      wordsAt = clock.now();
      toHome({ k: 'home', text, state: 'writing' });
      return;
    }
    if (c.k === 'catch') {
      // A message needs its person, named by the server; an answer is typed as it comes, before its person is known or when it has none.
      if (c.kind === null || (c.kind === 'tell' && (c.person === null || c.guess === true))) return;
      if (c.kind === 'ask' && NOT_FOUND.startsWith(text.toLowerCase())) {
        catchEventAt = clock.now();
        schedule();
        return;
      }
      wordsAt = clock.now();
      show(c.kind === 'tell' && c.person !== null
        ? { k: 'draft', id: null, person: c.person, text, state: 'writing', ...catchAbove(c, c.person), ...newerBut(newerOn(c, c.person), []) }
        : { k: 'answer', person: c.person, text, source: null });
      return;
    }
    if (c.k === 'draft' && c.state === 'writing') {
      // Its words have begun: the look in someone else's chat is over.
      wordsAt = clock.now();
      const { looking: _looking, ...rest } = c;
      show({ ...rest, text });
    } else if (c.k === 'answer' && writing(c)) {
      wordsAt = clock.now();
      show({ ...c, text });
    }
  }

  /** A finished draft waits for a tap, unless the lens would cut it: nothing is sent that the wearer could not read. */
  function draftEvent(e: Extract<ServerEvent, { t: 'draft' }>): void {
    const c = card;
    // The draft that waits shown again, with newer messages of theirs or who wrote (a first one never has them): only its own
    // card changes, and one put away since does not come back by it; her messages on it are in today's trail all the same. A draft
    // that comes back after a line's card took its place (age) is shown as a draft, with those messages and who wrote on it.
    if (e.newer !== undefined) cameOn(e.person, e.newer);
    if (e.age === undefined && (e.newer !== undefined || e.wrote !== undefined)) {
      if (c.k === 'draft' && c.id === e.id) shownAgain(c, e);
      return;
    }
    // A reply he suggests for a new message shows only over that message, or over its own reply look: swiped away, gone, or
    // under a line of the wearer's, it is not shown, and the server is told so: it lets that reply go.
    const over = (c.k === 'incoming' && c.asked !== true) || c.k === 'draft' ? c.person.chat === e.person.chat : false;
    if (e.arrived === true && !over) {
      session.send({ t: 'unseen', draft: e.id });
      return;
    }
    if (deps.fits && !deps.fits(e.text)) {
      session.send({ t: 'drop' });
      if (e.arrived === true) dark();
      else show({ k: 'gone', text: said, why: 'declined', person: e.person });
      return;
    }
    // A draft that comes back after a line's card or another draft took its place waits only for the rest of its time, and stands
    // again for the line it was written from, as the trail keeps it.
    draftAt = clock.now() - (e.age ?? 0);
    const saidFor = draftSaid.get(e.id);
    if (e.age !== undefined && saidFor !== undefined) said = saidFor;
    else keepSaid(e.id, said);
    if (nudge !== null && nudge.draft === null && e.person.chat === nudge.chat) nudge.draft = e.id;
    // The messages it answers: the server's, or the ones the lens already shows above it in that person's chat. When the
    // server's newest is the one shown, the card stays as it is (a new message's card keeps its lines), so it needs no page.
    // A new message kept alone above the words (came) stays so while the server's newest is that one, as its lines do (tall).
    const shown: Above = c.k === 'catch' ? catchAbove(c, e.person)
      : c.k === 'draft' && c.person.chat === e.person.chat ? { ...endOf({ answers: c.answers, more: c.more, tall: c.tall }), ...(c.came === true ? { came: true as const } : {}) }
      : c.k === 'incoming' && over ? endOf({ answers: c.message, tall: tallOn(c) ? true : undefined })
      : {};
    const kept = e.answers !== undefined && shown.answers !== undefined && same(shown.answers, e.answers)
      && (shown.tall === true || shown.came === true || JSON.stringify(shown.more ?? []) === JSON.stringify(e.more ?? []));
    const above = e.answers === undefined || kept ? shown : endOf({ answers: e.answers, more: e.more });
    // Their messages that came after the draft this one is written in place of stay above it, less any it answers: the server
    // shows them on it once it is kept, so the card does not drop them in between. A draft that comes back brings its own.
    const answered = [...(e.more ?? []), ...(e.answers === undefined ? [] : [e.answers])];
    const newer = newerBut(e.newer ?? newerOn(c, e.person), answered);
    show({
      k: 'draft', id: e.id, person: e.person, text: e.text, state: 'waiting', ...above, ...newer, ...endOf({ uses: e.uses }),
      ...(e.suggested === true ? { suggested: true as const } : {}), ...(e.arrived === true ? { arrived: true as const } : {}),
      ...(e.wrote !== undefined && e.wrote.length > 0 ? { wrote: e.wrote } : {}),
    });
  }

  /** The line a draft came with, kept for the last DRAFTS_SAID drafts, which the server may still bring back. */
  function keepSaid(id: string, text: string): void {
    draftSaid.delete(id);
    draftSaid.set(id, text);
    for (const old of draftSaid.keys()) {
      if (draftSaid.size <= DRAFTS_SAID) break;
      draftSaid.delete(old);
    }
  }

  /**
   * The draft that waits, shown again: with a newer message of theirs above it, it asks nothing more of the wearer and a send
   * window running on it stops, so he taps again with her message in view; a send already on its way goes on. Naming only who
   * wrote meanwhile, it changes nothing else: a window runs on.
   */
  function shownAgain(c: Draft, e: Extract<ServerEvent, { t: 'draft' }>): void {
    const newer = (e.newer?.length ?? 0) > (c.newer?.length ?? 0);
    const { unsure: _unsure, ...unasked } = c;
    const state = newer && (c.state === 'window' || c.state === 'stopped') ? 'waiting' : c.state;
    const next: Draft = {
      ...(newer ? unasked : c), state, ...(e.newer === undefined ? {} : { newer: e.newer }), ...(e.wrote === undefined ? {} : { wrote: e.wrote }),
    };
    if (flight !== null && flight.id === c.id) flight.end = endOf(next);   // its sent card keeps what it shows
    show(next);
  }

  /**
   * The draft being written answers these messages of theirs: they go above the words, from the catch on. Over a new
   * message it is the reply he suggests for it: the card turns into the reply look on the page it came with, its message
   * dim above, his words typed under it. The message keeps its lines, and the earlier ones it answers too wait for a page of
   * their own (a reply asked for), so the turn costs no page and does not blink.
   */
  function replyingEvent(e: Extract<ServerEvent, { t: 'replying' }>): void {
    const c = card;
    const more = e.more === undefined || e.more.length === 0 ? {} : { more: e.more };
    const reply: Reply = { chat: e.person.chat, message: e.message, ...more };
    if (c.k === 'catch' && c.kind !== 'ask' && (c.person === null || c.person.chat === e.person.chat)) {
      catchEventAt = clock.now();
      const { guess: _guess, ...rest } = c;
      // The message on the catch keeps its lines, and a new message stays alone, when the server names the same one as the
      // newest the line answers: the card keeps its page.
      const keep = c.reply !== undefined && (c.reply.tall === true || c.reply.came === true) && same(c.reply.message, e.message);
      // Those that came after the draft the catch was taken from stay above, after the ones the server names: the draft written in
      // its place does not answer them, so the card keeps them and its page.
      show({ ...rest, person: e.person, reply: keep ? c.reply! : staying(reply, newerOn(c, e.person)) });
    } else if (c.k === 'draft' && c.state === 'writing' && c.person.chat === e.person.chat) {
      const keep = (c.tall === true || c.came === true) && c.answers !== undefined && same(c.answers, e.message);
      if (!keep) {
        const { more: _more, tall: _tall, came: _came, newer: _newer, ...rest } = c;
        show({ ...rest, answers: e.message, ...more, ...newerBut(c.newer ?? [], [...(e.more ?? []), e.message]) });
      }
    } else if (c.k === 'incoming' && c.asked !== true && c.person.chat === e.person.chat) {
      const keep = tallOn(c) && same(c.message, e.message);
      const { looking: _looking, ...card } = c;
      cameFrom = { card, readAt };
      said = '';
      wordsAt = clock.now();
      show({
        k: 'draft', id: null, person: e.person, text: '', state: 'writing', ...(keep ? { answers: c.message, tall: true as const } : { answers: e.message, ...more }),
        suggested: true, arrived: true, ...(c.looking === undefined ? {} : { looking: c.looking }),
      });
    }
  }

  /**
   * He looks in someone else's chat for what the message needs: the catch, the new message or its reply being written says whose.
   * The message is written after its looks, so words a draft being written shows before one are none of it: they go.
   */
  function lookingEvent(name: string): void {
    const c = card;
    if (c.k === 'catch') {
      catchEventAt = clock.now();
      show({ ...c, step: 'looking', looking: name });
    } else if (c.k === 'incoming' && c.asked !== true) {
      show({ ...c, looking: name }, true);
    } else if (c.k === 'draft' && c.state === 'writing') {
      wordsAt = clock.now();
      show({ ...c, text: '', looking: name });
    }
  }

  /** A newer step than a look: the line that said whose chat he looks in goes. */
  function lookedEvent(): void {
    const c = card;
    if (c.k === 'incoming' && c.looking !== undefined) {
      const { looking: _looking, ...rest } = c;
      show(rest, true);
    } else if (c.k === 'draft' && c.state === 'writing' && c.looking !== undefined) {
      const { looking: _looking, ...rest } = c;
      show(rest);
    }
  }

  /**
   * A draft put away whose time ran out before it could come back: today's trail keeps it as a draft not sent, with the line it was
   * written from, and the lens says so once, in one line, unless something of the wearer's is on it. One the lens already said was
   * not sent (it let it go at its own time on the lens before a line took it away, or the server refused its send) is not said again.
   */
  function lapsedEvent(e: Extract<ServerEvent, { t: 'lapsed' }>): void {
    if (!unsentOnce(e.id)) return;
    keepTrail('dropped', draftSaid.get(e.id) ?? '', e.person, `Not sent to ${firstName(e.person.name)}: ${e.text}`);
    if (yields(card)) show({ k: 'gone', text: e.text, why: 'lapsed', person: e.person });
  }

  /**
   * Whether the card that is up gives way to a word the server says on its own: not while a finger is held or the lens is not the
   * app's, nor over a line, a draft, anything still being written, or a card the wearer opened himself (home, today, a message
   * view, a promise due).
   */
  function yields(c: Card): boolean {
    if (held || !(deps.free?.() ?? true)) return false;
    switch (c.k) {
      case 'catch':
      case 'draft':
      case 'home':
      case 'today':
      case 'source':
      case 'due':
      case 'tour':
      case 'reading':
      case 'offrecord':
      case 'whose':
        return false;
      case 'answer':
        return !writing(c);
      case 'whisper':
      case 'pledge':
        return c.state !== 'writing';
      default:
        return true;
    }
  }

  /** The wearer said something about the draft that waits that may mean send as well as drop: the lens asks, until a tap, a swipe or anything new. */
  function unsureEvent(id: string): void {
    const c = card;
    if (c.k === 'draft' && c.id === id && c.state === 'waiting' && c.unsure !== true) show({ ...c, unsure: true });
  }

  // ---- "Was that you?"

  /** The question a card asks, by its id; null for a card that asks none. */
  function questionOf(c: Card): string | null {
    if (c.k === 'whose') return c.id;
    return c.k === 'draft' && c.whose !== undefined ? c.whose.id : null;
  }

  /** The wearer's answer, told once: a tap is yes; a swipe, its time, or anything that takes it off the lens is no. */
  function tellWhose(id: string, yes: boolean): void {
    if (toldWhose === id) return;
    toldWhose = id;
    session.send({ t: 'mine', id, yes });
  }

  /**
   * A line that may not be the wearer's would write, change, send or drop a message, or stop the listening. Over the draft it is
   * about, when that draft is up and free to ask on (no finger held, no send out, the lens the app's), the draft asks at once: a line
   * under a card that is there anyway (a send window running on it stops). Any other question never lights the lens by itself: it is
   * held unseen for WHOSE_HOLD_MS, and only a tap on the dark lens brings it up (bringWhose). The server is told when it shows.
   */
  function whoseEvent(e: Extract<ServerEvent, { t: 'whose' }>): void {
    const c = card;
    dropHeld(true);
    const free = !held && flight === null && (deps.free?.() ?? true);
    if (free && e.draft !== undefined && c.k === 'draft' && c.id === e.draft && c.state !== 'writing' && c.state !== 'sending') {
      const { unsure: _unsure, whose: _whose, ...rest } = c;
      show({ ...rest, state: 'waiting', whose: { id: e.id, does: e.does } });
      session.send({ t: 'asked', id: e.id });
      return;
    }
    // A question shown before is answered: a newer one takes its place, held as any other.
    if (c.k === 'whose') show(c.under.k === 'dark' ? c.under : { k: 'dark' });
    heldWhose = {
      e,
      cancel: clock.after(WHOSE_HOLD_MS, () => {
        if (heldWhose?.e.id === e.id) dropHeld(true);
      }),
    };
  }

  /** The question held unseen goes: told no, unless the link it came on is gone. */
  function dropHeld(tell: boolean): void {
    const h = heldWhose;
    if (h === null) return;
    heldWhose = null;
    h.cancel();
    if (tell) tellWhose(h.e.id, false);
  }

  /**
   * A tap on the dark lens while a question is held: the card asks "Was that you?", and from then on a tap says yes and a swipe or its
   * time says no. false: no question is held, and the tap does what it does on a dark lens.
   */
  function bringWhose(): boolean {
    const h = heldWhose;
    if (h === null || held || flight !== null || !(deps.free?.() ?? true)) return false;
    heldWhose = null;
    h.cancel();
    show({ k: 'whose', id: h.e.id, heard: h.e.heard, does: h.e.does, under: { k: 'dark' } });
    session.send({ t: 'asked', id: h.e.id });
    return true;
  }

  /**
   * A tap or a swipe on "Was that you?" over a draft. Yes: the draft waits as it was, and what the line said follows from the server
   * (a send starts its window). No: nothing was done; a message written from the line goes, and any other draft waits on.
   */
  function answerOnDraft(d: Draft, p: Press): void {
    const q = d.whose!;
    const { whose: _whose, ...rest } = d;
    tellWhose(q.id, p === 'tap');
    if (p !== 'tap' && q.does === 'write') return show({ k: 'gone', text: d.text, why: 'dropped', person: d.person, ...endOf(d) });
    show({ ...rest, state: 'waiting' });
  }

  /** A tap or a swipe on "Was that you?" on its own card: told, then the card it covered while that is still worth showing, else dark. */
  function pressWhose(c: Whose, p: Press): void {
    tellWhose(c.id, p === 'tap');
    const u = c.under;
    const back = (u.k === 'draft' && u.state === 'waiting' && clock.now() < draftAt + DRAFT_LENS_MS) || (u.k === 'answer' && !writing(u))
      || u.k === 'incoming' || u.k === 'source' || (u.k === 'whisper' && u.state === 'whole');
    if (back) show(u);
    else dark();
  }

  function answerEvent(e: Extract<ServerEvent, { t: 'answer' }>, kind: 'answer' | 'whisper' = 'answer'): void {
    if (nowOpen && (card.k === 'home' || card.k === 'today')) {
      nowOpen = false;
      if (e.text !== NOBODY) keepTrail('answer', NOW_SAID, e.person, e.text);
      toHome({ k: 'home', text: e.text, state: 'done' });
      return;
    }
    nowOpen = false;
    keepTrail(kind, said, e.person, e.text);
    show(e.person !== null && e.source !== null
      ? { k: 'answer', person: e.person, text: e.text, source: e.source }
      : { k: 'answer', person: e.person, text: e.text, source: null, done: true, ...(e.heard === undefined ? {} : { heard: e.heard }), ...(e.by === undefined ? {} : { by: e.by }), ...(e.yours ? { yours: true as const } : {}) });
  }

  // ---- whispers

  /** An answer nobody asked for is on its way: up on a dark lens or in place of another whisper, and nowhere else. */
  function whisperEvent(asked: string): void {
    const c = card;
    const kept = c.k === 'answer' && keptText !== null && c.text === keptText && !writing(c);
    const promise = c.k === 'pledge' && c.state === 'whole' && !c.asked;   // a promise caught, in the whisper's family
    if (c.k !== 'dark' && c.k !== 'whisper' && !kept && !promise && !(c.k === 'tour' && c.whispers === true)) {
      whisperFlow = 'gone';
      return;
    }
    whisperFlow = 'up';
    whisperFrom = { person: null, source: null };
    wordsAt = clock.now();
    show({ k: 'whisper', asked, text: '', state: 'writing' });
  }

  /** A whisper's words: on its card while it is up and still written; a kept one's go on as an answer's. */
  function whisperWords(text: string): void {
    const c = card;
    if (whisperFlow === 'kept') return words(text);
    if (whisperFlow !== 'up' || c.k !== 'whisper' || c.state !== 'writing') return;
    wordsAt = clock.now();
    show({ ...c, text });
  }

  /** A whisper's answer: it is whole on its card, or a kept one is whole as an answer; either is kept in today's trail. */
  function whisperAnswer(e: Extract<ServerEvent, { t: 'answer' }>): void {
    const flow = whisperFlow;
    whisperFlow = null;
    const c = card;
    if (flow === 'kept') {
      answerEvent(e, 'whisper');
      keptText = e.text;
      return;
    }
    if (flow !== 'up' || c.k !== 'whisper' || c.state !== 'writing') return;
    whisperFrom = { person: e.person, source: e.source };
    keepTrail('whisper', c.asked, e.person, e.text);
    show({ ...c, text: e.text, state: 'whole' });
  }

  /** A whisper whose words are out ended with no answer: it leaves the lens, and nothing is kept. */
  function whisperEnds(): void {
    const flow = whisperFlow;
    whisperFlow = null;
    if ((flow === 'up' && card.k === 'whisper') || (flow === 'kept' && card.k === 'answer' && writing(card))) dark();
  }

  /** A tap keeps a whisper: the answer card, as if he had been asked. A swipe hushes him for five minutes. */
  function pressWhisper(c: Whisper, p: Press): void {
    if (c.state === 'hushed') return;
    if (p !== 'tap') {
      // In the tour he only shows that he would be quiet, so a whisper can be tried right after it.
      if (!touring) {
        session.send({ t: 'hush' });
        hushedUntil = clock.now() + HUSH_MS;
      }
      if (c.state === 'writing') whisperFlow = 'gone';
      show({ ...c, state: 'hushed' });
      return;
    }
    said = c.asked;
    session.send({ t: 'keep' });   // the server counts it as on the lens for an answer's time to read
    if (c.state === 'writing') {
      whisperFlow = 'kept';
      return show({ k: 'answer', person: null, text: c.text, source: null });
    }
    const { person, source } = whisperFrom;
    show(person !== null && source !== null ? { k: 'answer', person, text: c.text, source } : { k: 'answer', person: null, source: null, done: true, text: c.text });
    keptText = c.text;
  }

  // ---- promises

  /** Keeps a promise in the open list, at most 50: the same id takes its own place; else the oldest with no time gives way, or the oldest. True when it is new. */
  function keepPledge(p: Pledge): boolean {
    if (pledges.some((x) => x.id === p.id)) {
      pledges = pledges.map((x) => (x.id === p.id ? p : x));
      pledgesChanged();
      return false;
    }
    const list = [...pledges];
    while (list.length >= PLEDGES_MOST) {
      const i = list.findIndex((x) => x.due === null);
      list.splice(i >= 0 ? i : 0, 1);
    }
    pledges = [...list, p];
    pledgesChanged();
    return true;
  }

  /** A promise is being written down: up on a dark lens, over a whisper or a caught promise, or over the catch of the line that asked for it; kept with no card anywhere else. */
  function pledgingEvent(saidText: string): void {
    pledgeSaid = saidText;
    // Nothing of this shows or is kept in the tour: its lines are a demonstration.
    if (touring) {
      pledgeFlow = 'forgotten';
      return;
    }
    const c = card;
    const asked = c.k === 'catch';
    const room = c.k === 'dark' || c.k === 'whisper' || asked || (c.k === 'pledge' && c.state === 'whole');
    if (!room || !(deps.free?.() ?? true)) {
      pledgeFlow = 'unseen';
      return;
    }
    pledgeFlow = 'up';
    pledgeKept = false;
    wordsAt = clock.now();
    show({ k: 'pledge', id: null, said: saidText, text: '', due: null, asked, state: 'writing' });
  }

  /** A promise's words, typed on its card while it is up and being written. */
  function pledgeWords(text: string): void {
    const c = card;
    if (pledgeFlow !== 'up' || c.k !== 'pledge' || c.state !== 'writing') return;
    wordsAt = clock.now();
    show({ ...c, text });
  }

  /** A promise to keep: whole on its card when it is up; kept all the same with no card, unless it was swiped away first. */
  function pledgeEvent(p: Pledge, quiet: boolean): void {
    const flow = pledgeFlow;
    pledgeFlow = null;
    if (touring || flow === 'forgotten') return;
    const c = card;
    const up = flow === 'up' && c.k === 'pledge' && c.state === 'writing';
    if ((!quiet || (up && c.asked)) && !asked.includes(p.id)) asked = [...asked, p.id];
    if (p.from === 'talk' && clock.now() < playedUntil) {
      // One played conversation's promise stands at a time: playing it again does not fill the list.
      pledges = pledges.filter((x) => !played.has(x.id) || x.id === p.id);
      played.add(p.id);
    }
    // Every promise caught in the talk goes into today's trail; one from a message has its message there already.
    if (keepPledge(p) && p.from === 'talk' && !played.has(p.id)) keepTrail('pledge', flow === null ? '' : pledgeSaid, p.person, p.text);
    if (up) show({ ...c, id: p.id, text: p.text, due: p.due, asked: c.asked || !quiet, state: 'whole' });
  }

  /** A promise swiped away: off the list, the phone, the server's memory and today's trail. */
  function forget(id: string, text: string): void {
    pledges = pledges.filter((p) => p.id !== id);
    pledgesChanged();
    const i = trail.findIndex((e) => e.kind === 'pledge' && e.text === text);
    if (i < 0) return;
    trail = trail.filter((_, j) => j !== i);
    if (keeps && trailDay !== '') void store.set(`fidget.trail.${trailDay}`, JSON.stringify(trail));
    changed();
  }

  /** A tap keeps a caught promise up for its time to read; a swipe forgets it. */
  function pressPledge(c: Heard, p: Press): void {
    if (c.state === 'forgotten') return;
    if (p === 'tap') {
      pledgeKept = true;
      if (readAt !== null) readAt = clock.now();
      return schedule();
    }
    if (c.state === 'writing') pledgeFlow = 'forgotten';
    else if (c.id !== null) forget(c.id, c.text);
    show({ ...c, state: 'forgotten' });
  }

  /** The open promises whose time has come, the oldest first. */
  /** The open promises that are the wearer's own: all but those of a played conversation. */
  function real(): Pledge[] {
    return pledges.filter((p) => !played.has(p.id));
  }

  function dueNow(): Pledge[] {
    const now = clock.now();
    return real().filter((p) => p.due !== null && Date.parse(p.due) <= now).sort((a, b) => Date.parse(a.due ?? '') - Date.parse(b.due ?? ''));
  }

  /** Whether nothing is going on: no finger down, no line, whisper or promise under way, no send out, and the lens the app's. */
  function lensQuiet(): boolean {
    return !held && whisperFlow !== 'up' && whisperFlow !== 'kept' && pledgeFlow !== 'up' && !nowOpen && flight === null && !touring && (deps.free?.() ?? true);
  }

  /** How long the lens is dark before a due promise comes: longer for one that fell due while the app was closed. */
  function quietFor(p: Pledge): number {
    return Date.parse(p.due ?? '') <= startedAt ? START_QUIET_MS : DUE_QUIET_MS;
  }

  /** The one timer for the promises: for the nearest time to come, or, with one due, for when the dark lens has been quiet long enough. */
  function armDue(): void {
    cancelDue?.();
    cancelDue = null;
    if (touring) return;
    const now = clock.now();
    const first = dueNow()[0];
    let at: number | null = null;
    if (first !== undefined) {
      // One is due: it waits for a dark lens, which looks again when it comes.
      if (card.k !== 'dark') return;
      at = Math.max(now, darkAt + quietFor(first));
      if (at <= now && !lensQuiet()) at = now + DUE_QUIET_MS;
    } else {
      const times = real().flatMap((p) => (p.due === null ? [] : [Date.parse(p.due)])).filter((t) => t > now);
      if (times.length > 0) at = Math.min(...times);
    }
    if (at === null) return;
    cancelDue = clock.after(at - now, () => {
      cancelDue = null;
      lookDue();
    });
  }

  /** The time has come: the oldest due promise goes up on a quiet dark lens, or waits. */
  function lookDue(): void {
    const first = dueNow()[0];
    if (first !== undefined && card.k === 'dark' && lensQuiet() && clock.now() >= darkAt + quietFor(first)) {
      show({ k: 'due', pledge: first, asked: asked.includes(first.id), state: 'up' });
      return;
    }
    armDue();
  }

  /** A promise comes back at another time. */
  function moveDue(id: string, due: string): void {
    if (!pledges.some((p) => p.id === id)) return;
    pledges = pledges.map((p) => (p.id === id ? { ...p, due } : p));
    pledgesChanged();
  }

  /** Put off: three hours on, or 09:00 tomorrow when that is in the night; with its line for 1.2 s, or (its time to read over) straight to dark. */
  function laterDue(c: Due, said: boolean): void {
    moveDue(c.pledge.id, laterFrom(clock.now(), deps.zone));
    if (said) show({ k: 'due', pledge: c.pledge, asked: c.asked, state: 'later' });
    else expire();
  }

  /** A tap: a nudge to the person who owes it, when the inbox has them; else it is done. A swipe puts it off. */
  function pressDue(c: Due, p: Press): void {
    if (c.state !== 'up') return;
    if (p !== 'tap') return laterDue(c, true);
    if (c.leaving === true) return keep(c);
    const q = c.pledge;
    if (!q.mine && q.person !== null) return nudgeFor(q, q.person);
    pledges = pledges.filter((x) => x.id !== q.id);
    pledgesChanged();
    show({ k: 'due', pledge: q, asked: c.asked, state: 'done' });
  }

  /** Writes `nudge`: the server writes them a draft, an ordinary one that only a tap sends. Until then the promise is put off, so it does not come back over its own draft. */
  function nudgeFor(q: Pledge, person: Person): void {
    if (!session.send({ t: 'nudge', id: q.id })) return;
    nudge = { id: q.id, chat: person.chat, draft: null };
    moveDue(q.id, laterFrom(clock.now(), deps.zone));
    said = q.text;
    catchEventAt = clock.now();
    show({ k: 'catch', kind: 'tell', heard: '', person, step: 'writing' });
  }

  /** The recent direct chats for the phone page, and who of them may reach the lens. */
  function chats(e: Extract<ServerEvent, { t: 'chats' }>): void {
    people = e.people.map((p) => ({ chat: p.chat, name: p.name, network: p.network, picked: false }));
    mark(e.picked);
  }

  /** Marks who is picked on the phone page's people. */
  function mark(who: Picked): void {
    people = people.map((p) => ({ ...p, picked: who === 'all' || who.includes(p.chat) }));
    everyone = who === 'all';
    changed();
  }

  /** The home card's words: on the lens when it is up, or kept for coming back to it from today's trail. */
  function toHome(next: Home): void {
    if (card.k === 'home') show(next);
    else homeCard = next;
  }

  /** A tap on a dark lens: the home card at once, and `now` asks the server who is waiting. */
  function wake(): void {
    home(ready && session.send({ t: 'now' }));
  }

  /** The home card with bars while who is waiting is being asked (open), or with none. */
  function home(open: boolean): void {
    nowOpen = open;
    nowCaught = false;
    wordsAt = clock.now();
    show({ k: 'home', text: '', state: open ? 'waiting' : 'none' });
  }

  /** The wearer is done with the home card: a `now` still being worked on ends, so its answer does not light the lens again. */
  function closeNow(): void {
    if (nowOpen) session.send({ t: 'drop' });
    nowOpen = false;
  }

  function pressHome(c: Home, p: Press): void {
    if (p === 'tap' && c.leaving === true) return keep(c);
    if (p === 'up') return showToday(trail.length);
    closeNow();
    if (p === 'tap' && record) return setRecord(false);
    dark();
  }

  function dismiss(why: Extract<ServerEvent, { t: 'dismiss' }>['why'], pledge = false): void {
    const c = card;
    if (pledge) {
      // A promise the server dropped once its words were out (one said again, or one it could not keep): its card, while it is
      // still written, leaves at once, and nothing of it is kept; the words after it are another line's. Any other card stays.
      const up = pledgeFlow === 'up' && c.k === 'pledge' && c.state === 'writing';
      pledgeFlow = null;
      if (up) dark();
      return;
    }
    if (why === 'not_for_fidget' && whisperFlow !== null) return whisperEnds();
    switch (why) {
      case 'not_for_fidget':
        // A line's catch closes once the server has spoken of it: a catch the lens put up for a press is no line's yet.
        if (c.k === 'catch') {
          if (catchEventAt !== null) dark();
        } else if (c.k === 'incoming' && c.looking !== undefined) {
          // The reply he looked for came to nothing: the line that said whose chat he looks in goes.
          const { looking: _looking, ...rest } = c;
          show(rest, true);
        } else if (c.k === 'draft' && c.state === 'writing' && c.arrived === true) {
          cameBack();
        }
        return;
      case 'scratched':
        if (c.k === 'draft') {
          if (c.state !== 'sending') show({ k: 'gone', text: c.text, why: 'scratched', person: c.person, ...endOf(c) });
        } else if (c.k === 'catch') {
          if (said === '') dark();   // nothing was heard, so there is nothing to cross out
          else show({ k: 'gone', text: said, why: 'scratched', person: c.person, ...(c.reply === undefined ? {} : endOf({ answers: c.reply.message, more: c.reply.more, tall: c.reply.tall })) });
        } else if (c.k !== 'dark' && c.k !== 'offrecord' && c.k !== 'tour' && c.k !== 'reading') {
          dark();
        }
        return;
      case 'dropped':
        if (c.k === 'draft' && c.state === 'sending') {
          flight = null;
          show({ k: 'gone', text: c.text, why: 'dropped', person: c.person, ...endOf(c) });
        } else if (flight !== null && !flight.taken) {
          // A send written just before a newer message of theirs or a line took the lens was refused: its draft had gone, so nothing went.
          const f = flight;
          flight = null;
          unsentOnce(f.id);
          keepTrail('dropped', f.said, f.person, `Not sent to ${firstName(f.person.name)}: ${f.text}`);
        }
        return;
      case 'declined':
        show({ k: 'gone', text: said, why: 'declined', person: c.k === 'catch' || c.k === 'draft' ? c.person : null });
        return;
    }
  }

  /** The reply he suggested for a new message came to nothing while written: her message's card again for what is left of its time to read, else dark. */
  function cameBack(): void {
    const back = cameFrom;
    cameFrom = null;
    if (back === null || (back.readAt !== null && clock.now() >= back.readAt + readMs(back.card))) return dark();
    readAt = back.readAt;
    show(back.card, true);
  }

  function error(e: Extract<ServerEvent, { t: 'error' }>): void {
    if (e.kind === 'speech') {
      nohearUntil = clock.now() + NOHEAR_MS;
      cancelNohear?.();
      cancelNohear = clock.after(NOHEAR_MS, () => {
        cancelNohear = null;
        changed();
      });
      changed();
      const now = clock.now();
      if (held || now - holdEndedAt <= SPEECH_AFTER_HOLD_MS || card.k === 'catch') show({ k: 'error', kind: 'speech' });
      return;
    }
    if (e.kind === 'chesly_key' || e.kind === 'chesly_plan') {
      notSetup = true;
      keyProblem = e.kind === 'chesly_key' ? 'refused' : 'plan';
    }
    if (e.kind === 'off') paused = true;
    if (e.kind === 'resting') resting = true;
    if (e.kind === 'busy') {
      // The link tries again by itself: the card stays until a session is ready, and is not written again for each try.
      busy = true;
      changed();
      if (card.k !== 'error' || card.kind !== 'busy') show({ k: 'error', kind: 'busy' });
      return;
    }
    if (e.kind === 'send_limit' || e.kind === 'chesly_key' || e.kind === 'chesly_plan') flight = null;
    changed();
    // Chesly not answering before any session said ready: the session could not start, and the link opens another by itself.
    const starting = e.kind === 'chesly_down' && !ready;
    show({ k: 'error', kind: e.kind, ...(e.retryIn === undefined ? {} : { retryIn: e.retryIn }), ...(starting ? { starting } : {}) });
  }

  function readyEvent(e: Extract<ServerEvent, { t: 'ready' }>): void {
    ready = true;
    paused = false;
    busy = false;
    resting = false;
    notSetup = false;
    keyProblem = 'none';
    mode = e.mode;
    const relisten = e.listen !== listen;
    listen = e.listen;
    // The tour's own session hears the whole conversation; the ears and the phone keep the wearer's choice.
    if (!touring) voices = e.voices;
    changed();
    if (relisten) deps.restyle();
    // A new session starts on the record and unhushed; tell it the wearer is still off it, and still hushed for what is left
    // of the hush. A ready of the same session (a change of listening or voices) is told the same, which changes nothing there.
    if (record) session.send({ t: 'record', off: true });
    // A new session knows no promises: it is told the open ones.
    if (real().length > 0) session.send({ t: 'pledges', open: real() });
    if (clock.now() < hushedUntil) session.send({ t: 'hush', forMs: hushedUntil - clock.now() });
    if (card.k === 'error' && (card.kind === 'offline' || card.kind === 'busy')) dark();
  }

  /** Off the record or back on it, by the wearer's word or the server's. */
  function goRecord(off: boolean): void {
    if (off === record) return;
    record = off;
    changed();
    if (off) {
      show({ k: 'offrecord' });
    } else {
      said = '';
      freshCatch(null, '', false);
    }
  }

  function event(e: ServerEvent): void {
    // A line of the wearer's, or a new session, ends a whisper still coming: the words after it are that line's.
    if (LINE_EVENTS.has(e.t)) whisperFlow = null;
    // A new line, or a new session: a promise still coming is kept with no card, and the words after it are the line's.
    if (e.t === 'catch' || e.t === 'ready') pledgeFlow = null;
    // Something written, or a person not found by the judge: the server's providers answer again after a rest.
    if (resting && (e.t === 'words' || e.t === 'answer' || e.t === 'draft' || e.t === 'notfound')) {
      resting = false;
      changed();
    }
    switch (e.t) {
      case 'ready':
        return readyEvent(e);
      case 'catch':
        return catchEvent(e.kind);
      case 'heard':
        return onCatch((c) => {
          said = e.text;
          return { ...c, heard: e.text };
        });
      case 'person':
        // A line about someone else answers none of the message on the catch.
        return onCatch(({ guess: _guess, reply, ...c }) => ({ ...c, person: e.person, ...(reply !== undefined && reply.chat === e.person.chat ? { reply } : {}) }));
      case 'replying':
        return replyingEvent(e);
      case 'sendit':
        return sendIt(e.id);
      case 'step':
        if (e.step === 'looking') return lookingEvent(e.name ?? '');
        lookedEvent();
        // Writing with nobody to read from: a question about the world, which Fidget answers himself.
        return onCatch(({ looking: _looking, ...c }) => ({
          ...c,
          step: e.step === 'writing' && c.kind === 'ask' && c.person === null && c.step !== 'reading' && c.step !== 'further' && c.step !== 'looking' ? 'thinking' : e.step,
        }));
      case 'unsure':
        return unsureEvent(e.id);
      case 'whose':
        return whoseEvent(e);
      case 'whisper':
        return whisperEvent(e.asked);
      case 'words':
        if (pledgeFlow !== null) return pledgeWords(e.text);
        return whisperFlow === null ? words(e.text) : whisperWords(e.text);
      case 'pledging':
        return pledgingEvent(e.said);
      case 'pledge':
        return pledgeEvent(e.pledge, e.quiet);
      case 'draft':
        return draftEvent(e);
      case 'answer':
        if (e.quiet === true) return whisperAnswer(e);
        return answerEvent(e);
      case 'notfound':
        return show(e.name === undefined ? { k: 'notfound', person: e.person, heard: said } : { k: 'notfound', person: e.person, name: e.name, heard: said });
      case 'lapsed':
        return lapsedEvent(e);
      case 'sending':
        if (flight !== null && flight.id === e.id) flight.taken = true;
        return;
      case 'sent':
        return sent(e);
      case 'failed':
        return failed(e);
      case 'dismiss':
        return dismiss(e.why, e.pledge === true);
      case 'offrecord':
        return goRecord(e.off);
      case 'error':
        return error(e);
      case 'incoming':
        // One the wearer asked to answer did not arrive, and the tour's own answers are the tour's: the sample inbox's first new
        // message is still to come after them.
        if (mode === 'sample' && e.asked !== true && !touring) arrived = true;
        if (deps.arrive !== undefined && e.person.chat === deps.arrive.chat && e.message.text === deps.arrive.text) arriveCame = true;
        // Outside the tour, which asks for no suggestions, a reply may come under it: it is laid out for one.
        return show({ k: 'incoming', person: e.person, message: e.message, gist: e.gist, ...(e.asked === true ? { asked: true as const } : {}), ...(touring ? {} : { suggest: true as const }) });
      case 'chats':
        return chats(e);
      case 'wake':
        return home(true);   // his name alone: the server is already asking who is waiting
      default:
        return;   // an event this build does not know
    }
  }

  // ---- the link

  function armOffline(): void {
    cancelOffline?.();
    cancelOffline = clock.after(OFFLINE_AFTER_MS, () => {
      cancelOffline = null;
      offline = true;
      changed();
      if (card.k !== 'gone' && card.k !== 'failed') show({ k: 'error', kind: 'offline' });
    });
  }

  function link(up: boolean): void {
    if (up === linkUp) return;
    linkUp = up;
    if (up) {
      cancelOffline?.();
      cancelOffline = null;
      offline = false;
      changed();
      return;
    }
    ready = false;
    whisperFlow = null;   // the old session's whisper can no longer go on
    pledgeFlow = null;
    dropHeld(false);      // the old session's question can no longer be answered
    const saidText = flight?.said ?? said;
    flight = null;   // the old session's results can no longer arrive
    changed();
    const c = card;
    if (c.k === 'draft') {
      if (c.state === 'sending') unsent(c.person, c.text, false, saidText, c);
      else show({ k: 'gone', text: c.text, why: 'dropped', person: c.person, ...endOf(c) });
    }
    armOffline();
  }

  // ---- input

  /** Writes `other` for a person with other matching chats; true when it went out. */
  function other(person: Person): boolean {
    if (person.others <= 0 || !session.send({ t: 'other' })) return false;
    again = true;
    return true;
  }

  function drop(d: Draft): void {
    session.send({ t: 'drop' });
    // A reply he suggested for a new message, swiped away: the message counts as seen, as a swipe on a new message does.
    if (d.arrived === true) {
      session.send({ t: 'closed' });
      return dark();
    }
    show({ k: 'gone', text: d.text, why: 'dropped', person: d.person, ...endOf(d) });
  }

  /** The window begins: only for a waiting draft that has its id and whose words are all on the lens. Its question, if it asked one, is answered. */
  function startWindow(d: Draft): void {
    if (d.state !== 'waiting' || d.id === null || d.whose !== undefined || !deps.settled()) return;
    windowAt = null;
    const { unsure: _unsure, ...rest } = d;
    show({ ...rest, state: 'window' });
  }

  /** The wearer said to send the draft that waits: what a tap on it does, for that draft and no other. */
  function sendIt(id: string): void {
    const c = card;
    if (c.k === 'draft' && c.id === id) startWindow(c);
  }

  function pressDraft(d: Draft, p: Press): void {
    if (d.state === 'writing' && d.arrived === true && p !== 'tap') {
      // His reply to a new message, still being written: a swipe leaves the message for later, as on its card, and he stops.
      session.send({ t: 'closed' });
      return dark();
    }
    if (d.state === 'waiting' && d.whose !== undefined) return answerOnDraft(d, p);
    if (d.state === 'waiting') {
      if (p === 'tap') return startWindow(d);
      // Asked whether to send it or drop it, any swipe drops it.
      if (p === 'up' && d.person.others > 0 && d.unsure !== true) {
        other(d.person);
        return;
      }
      drop(d);
      return;
    }
    if (d.state === 'window' && p !== 'tap') stopWindow();
  }

  /** The two seconds stop: at a swipe, or when the wearer can no longer see the lens. */
  function stopWindow(): void {
    const c = card;
    if (c.k !== 'draft' || c.state !== 'window') return;
    stoppedAt = clock.now();
    show({ ...c, state: 'stopped' });
  }

  function press(p: Press): void {
    const c = card;
    switch (c.k) {
      case 'draft':
        return pressDraft(c, p);
      case 'answer':
        if (writing(c)) {
          // Closing an answer still being written also ends its line, so the finished answer does not light the lens again.
          session.send({ t: 'drop' });
          return dark();
        }
        if (p === 'tap' && c.leaving === true) return keep(c);
        // With no message to open, a tap keeps the answer for its time to read again, as its hint says, once the lens has
        // shown it whole (before that no time runs, so a tap does nothing); a swipe closes it.
        if (c.person === null || c.source === null) return p !== 'tap' ? dark() : readAt === null ? undefined : keep(c);
        if (p === 'tap') {
          show({ k: 'source', person: c.person, text: c.text, source: c.source });
          return stillAbout(card);
        }
        if (p === 'up' && c.person.others > 0) {
          other(c.person);
          return;
        }
        return dark();
      case 'source':
        if (p === 'tap' && c.leaving === true) return keep(c);
        if (p === 'tap') {
          show({ k: 'answer', person: c.person, text: c.text, source: c.source });
          return stillAbout(card);
        }
        return dark();
      case 'catch':
        if (p === 'tap') return;
        session.send({ t: 'drop' });
        return dark();
      case 'offrecord':
        if (p === 'tap') setRecord(false);
        return;
      case 'dark':
        // A question held unseen comes up first; with none, who is waiting.
        if (p === 'tap' && !bringWhose()) wake();
        return;
      case 'home':
        return pressHome(c, p);
      case 'today':
        return pressToday(c, p);
      case 'whisper':
        return pressWhisper(c, p);
      case 'pledge':
        return pressPledge(c, p);
      case 'due':
        return pressDue(c, p);
      case 'incoming':
        // What the wearer says next answers it; a tap only keeps it, and a swipe leaves it for later and tells the server it is gone.
        if (p === 'tap') return c.leaving === true ? keep(c) : undefined;
        session.send({ t: 'closed' });
        return dark();
      case 'tour':
      case 'reading':
        return;
      case 'whose':
        return pressWhose(c, p);
      default:
        return dark();   // failed, error, notfound, gone, sent
    }
  }

  function writeHoldEnd(): void {
    cancelHoldEnd?.();
    cancelHoldEnd = null;
    session.send({ t: 'hold', on: false });
  }

  function hold(on: boolean): void {
    if (on === held) return;
    if (on) {
      // A release not yet written goes out first, so the server sees the holds in order.
      if (cancelHoldEnd !== null) writeHoldEnd();
      held = true;
      changed();
      deps.hold(true);
      if (card.k === 'home' || card.k === 'today') closeNow();
      session.send({ t: 'hold', on: true });
      const busy = card.k === 'draft' || card.k === 'answer' || card.k === 'source' || card.k === 'catch';
      if (!busy && !record && ready) {
        said = '';
        freshCatch(null, '', false);
      } else {
        schedule();
      }
      return;
    }
    held = false;
    holdEndedAt = clock.now();
    changed();
    deps.hold(false);
    cancelHoldEnd = clock.after(HOLD_END_MS, writeHoldEnd);
    schedule();
  }

  function input(i: Input, from: 'glasses' | 'script' | 'tour' = 'glasses'): void {
    if (deps.scripted && from === 'glasses' && SCRIPTED.has(i.t)) return;
    switch (i.t) {
      case 'double':
        return deps.exit();
      case 'hold':
        return hold(i.on);
      case 'front':
        front = i.on;
        changed();
        if (i.on) deps.redraw();
        else stopWindow();
        return;
      case 'worn':
        worn = i.on;
        changed();
        if (!i.on) stopWindow();
        return;
      case 'menu':
        if (i.id === MENU.record) setRecord(!record);
        else if (i.id === MENU.listen) void setListen(listen === 'always' ? 'hold' : 'always');
        return;
      default:
        return press(i.t);
    }
  }

  // ---- settings

  function setRecord(off: boolean): void {
    session.send({ t: 'record', off });
    goRecord(off);
  }

  async function setListen(next: Listen): Promise<void> {
    if (next !== listen) {
      listen = next;
      changed();
      deps.restyle();   // the menu's names follow the mode
    }
    session.send({ t: 'listen', mode: next });
    await store.set('fidget.listen', next);
  }

  async function setVoices(next: 'all' | 'mine'): Promise<void> {
    if (next !== voices) {
      voices = next;
      changed();
    }
    session.send({ t: 'voices', mode: next });
    await store.set('fidget.voices', next);
  }

  /** The open promises changed: the phone page, the phone's store and the server's memory follow. */
  function pledgesChanged(): void {
    asked = asked.filter((id) => pledges.some((p) => p.id === id));
    changed();
    session.send({ t: 'pledges', open: real() });
    if (keeps) {
      void store.set('fidget.pledges', JSON.stringify(real()));
      void store.set('fidget.asked', JSON.stringify(asked));
    }
    armDue();
  }

  function donePledge(id: string): void {
    if (!pledges.some((p) => p.id === id)) return;
    pledges = pledges.filter((p) => p.id !== id);
    pledgesChanged();
    // Ticked off on the phone while it is on the lens: the card goes too.
    if ((card.k === 'pledge' && card.id === id && card.state === 'whole') || (card.k === 'due' && card.pledge.id === id && card.state === 'up')) dark();
  }

  async function setKey(next: string | null): Promise<void> {
    const had = key !== '';
    key = (next ?? '').trim();
    // While a script plays the key is only kept for later: the session stays on the sample inbox.
    if (!keeps) return store.set('fidget.key', key);
    // His own messages after the sample inbox: what he tried there was a trial, not his day. Today's trail goes, and so do
    // the promises of a played conversation and those made to the sample's people. A promise he made to nobody the sample
    // holds is his own, and stays.
    if (!had && key !== '') {
      trail = [];
      if (trailDay !== '') void store.set(`fidget.trail.${trailDay}`, '');
      const mine = real().filter((p) => p.person === null || !p.person.chat.startsWith(SAMPLE_CHAT));
      if (mine.length !== pledges.length) {
        pledges = mine;
        pledgesChanged();
      }
    }
    mode = key ? 'account' : 'sample';
    keyProblem = 'none';
    notSetup = false;
    // Another inbox has other chats: who was picked goes, and the server says who is picked there.
    picked = null;
    arrived = false;
    people = [];
    everyone = false;
    changed();
    session.reconnect();
    await Promise.all([store.set('fidget.key', key), store.set('fidget.picked', '')]);
  }

  function setPicked(next: Picked): void {
    picked = next === 'all' ? 'all' : [...next];
    mark(picked);
    session.send({ t: 'people', picked });
    if (keeps) void store.set('fidget.picked', JSON.stringify(picked));
  }

  async function start(): Promise<void> {
    const read = (k: string): Promise<string> => store.get(k).catch(() => '');
    const day = deps.today();
    const [storedKey, storedListen, storedCount, storedPicked, storedTrail, marked, storedVoices, storedPledges, storedAsked] = await Promise.all([
      read('fidget.key'), read('fidget.listen'), read(`fidget.sent.${day}`), read('fidget.picked'), read(`fidget.trail.${day}`), read('fidget.trail'), read('fidget.voices'), read('fidget.pledges'), read('fidget.asked'),
    ]);
    // A script plays on the sample inbox with nobody picked, whatever the wearer stored, and leaves the wearer's trail alone.
    picked = keeps ? pickedOf(storedPicked) : [];
    trailDay = day;
    trailMarked = keeps ? marked : day;
    trail = keeps && marked === day ? trailOf(storedTrail) : [];
    if (keeps && marked !== '' && marked !== day) void store.set(`fidget.trail.${marked}`, '');
    key = storedKey.trim();
    mode = key && keeps ? 'account' : 'sample';
    listen = storedListen === 'hold' ? 'hold' : 'always';
    // A script plays scenes of two voices, so it hears the whole conversation whatever the wearer stored.
    voices = keeps && storedVoices === 'mine' ? 'mine' : 'all';
    // A script keeps a list of its own, and leaves the wearer's promises alone.
    pledges = keeps ? storedPledgesOf(storedPledges) : [];
    asked = keeps ? idsOf(storedAsked).filter((id) => pledges.some((p) => p.id === id)) : [];
    // Promises due before now fell due while the app was closed: they come one at a time once the lens has been dark a while.
    startedAt = clock.now();
    darkAt = startedAt;
    sentDay = day;
    const n = Number.parseInt(storedCount, 10);
    sentCount = Number.isFinite(n) && n > 0 ? n : 0;
    changed();
    armDue();
    if (!linkUp) armOffline();
  }

  /** The hello for the next socket: the wearer's own inbox and choices, or, while the tour runs, the sample inbox as it comes. */
  function hello(): Hello {
    // Mia's first new message would stand in the way of her reply to the tour's send: in the tour it has come already.
    // The tour asks for no reply suggested for a new message: its steps are what it shows.
    if (touring) return { mode: 'sample', listen, zone: deps.zone, arrived: true, suggest: false };
    // A script's one more new message is asked for on the sample inbox until it has come.
    const arrive = !keeps && deps.arrive !== undefined && !arriveCame ? { arrive: deps.arrive } : {};
    const base: Hello = key && keeps
      ? { mode: 'account', cheslyKey: key, listen, zone: deps.zone }
      : { mode: 'sample', listen, zone: deps.zone, ...(arrived ? { arrived: true as const } : {}), ...arrive };
    // The server hears the whole conversation unless it is told otherwise, so only `mine` is said.
    const told: Hello = voices === 'mine' ? { ...base, voices } : base;
    return picked === null ? told : { ...told, picked };
  }

  /** The tour's last step tries a key, or takes back one that did not work: one new session either way. */
  function tourKey(next: string | null): Promise<void> {
    touring = next === null;
    darkAt = clock.now();
    armDue();
    return setKey(next);
  }

  /** The tour begins or ends: the session reconnects when its hello is not the one it has. */
  function tour(on: boolean): void {
    if (on === touring) return;
    const was = JSON.stringify(hello());
    touring = on;
    // Back from the tour, the lens is the app's from now: a promise due waits for it to be quiet a while.
    darkAt = clock.now();
    armDue();
    if (JSON.stringify(hello()) !== was) session.reconnect();
  }

  return {
    start,
    event,
    link,
    micOk(ok) {
      micRefused = !ok;
      changed();
    },
    input,
    say(text, who, fromPlay) {
      if (fromPlay === true) playedUntil = clock.now() + PLAYED_MS;
      return session.send(who === undefined ? { t: 'say', text } : { t: 'say', text, heard: true, who });
    },
    setKey,
    keyed: () => key !== '',
    tourKey,
    setListen,
    setVoices,
    donePledge,
    setRecord,
    hello,
    setPicked,
    clearTrail,
    at: () => ({ listen, record }),
    card: () => card,
    shown() {
      if (card.k === 'draft' && card.state === 'window') {
        if (windowAt !== null) return;
        windowAt = clock.now();
        return schedule();
      }
      if (readAt !== null) return;
      if (card.k === 'whisper' || card.k === 'pledge') {
        // A whisper's time on the lens, and a caught promise's, runs from when its words are whole there.
        if (card.state !== 'whole') return;
        readAt = clock.now();
        schedule();
        return;
      }
      if (!isRead(card)) return;
      readAt = clock.now();
      schedule();
    },
    put: (next) => show(next),
    tour,
    reschedule() {
      // The card was kept for the tour: its own time starts again from now.
      shownAt = clock.now();
      if (readAt !== null) readAt = clock.now();
      schedule();
    },
    keep() {
      stillAbout(card);
    },
    online: () => linkUp,
  };
}
