// One turn: a spoken or typed line becomes a draft, an answer, a command or nothing.
// Every event goes through emit(), which goes quiet for good once cancel() is called.

import type { Bubble, Person, Pledge, ServerEvent, Source } from '@fidget/shared';
import { InboxError, type Inbox, type InboxMessage, type InboxPerson } from '../inbox/types';
import { JevError, choice, noul, type Jev } from '../jev/client';
import {
  ASKS_BAR, ASKS_QUESTION, BAR, READS, SCREEN, candidateNames, continuesQuestion, cutOf, cutQuestion, judgeQuestions, lineState, namesInTalk, onlyName, partialQuestions, personKey, saysName, scanQuestions, scanState,
  rewriteCheck, talkKey, topHits, withoutName,
  type About, type Shows,
} from '../jev/questions';
import type { WriteResult, Writer } from '../writer/claude';
import type { PromptHeard, PromptMessage, PromptTalk, WriteJob } from '../writer/prompts';
import type { TalkLine, Voice } from './talk';
import { againOf, makePledge, wirePerson } from './keep';
import { dueLine } from './pledges';
import { decide, near, type Signals } from './world';

/** The judge's scores for a line judged whole, for the bench. */
export type Scores = Omit<Extract<ServerEvent, { t: 'judged' }>, 't'>;

export interface TurnDeps {
  inbox: Inbox; jev: Jev; writer: Writer; emit: (e: ServerEvent) => void; now: () => Date; zone: string; names: string[]; newId: () => string;
  judged?: (scores: Scores) => void;   // the judge's scores, for each line judged whole
  pledges?: () => Pledge[];            // the open promises: for no doubles, the answers about them and the home card
  after?: (ms: number, fn: () => void) => () => void;   // a timer: fn runs after ms unless what it returns is called first
}

/**
 * How a turn starts. held: the wearer held the temple or typed the line. lens: the person on the lens.
 * after: a question taken early from the same stretch of speech, just before this line. cut: called when the words so far
 * hold a complete question that has ended, with its words; the session then runs them as a line of their own.
 */
export interface TurnStart {
  held: boolean;
  lens: InboxPerson | null;
  after?: string | null;
  cut?: ((words: string[], question: string) => void) | null;
  voice?: Voice;              // whose voice the line is in: the wearer's when left out
  around?: () => Around;      // what the session knows around the line when it is judged
  whisper?: () => Promise<boolean>;   // the line is to become a whisper: whether the session lets one start, once it may
}

/**
 * An answer that went out, as a line that follows on from it needs it. topic: what it was about; person: the chat it came
 * from. tell: it asked the wearer what to tell that person, so the wearer's next words are the message.
 */
export interface Before { question: string; answer: string; quiet: boolean; topic: 'world' | 'inbox' | 'person' | 'promises'; person: InboxPerson | null; tell?: boolean }

/** What the session knows around a line when it is judged. */
export interface Around {
  talk: TalkLine[];                // the talk just before it, oldest first
  talk90?: TalkLine[];             // all of the talk of the last 90 seconds before it, oldest first; the six lines of `talk` when left out
  shows: Shows;
  spokeAgoMs: number | null;       // since the wearer last said something
  hushed: boolean;
  busy: boolean;                   // a line of the wearer's is being worked on, a draft waits or a send is out
  before: Before | null;           // an answer that went out in the last 15 seconds
  incoming: { person: InboxPerson; text: string } | null;   // the new message on the lens, while its card is up
  draft?: { person: InboxPerson; text: string } | null;     // the draft that waits on the lens
  // The draft that waits is written whole, not on its way and nothing rewrites it: true, it may be sent or dropped by voice; false, only
  // dropped (sending by voice is off); left out, neither.
  sendable?: boolean;
  // The new message the draft that waits is his suggestion for, while it waits: the wearer's own answer to it replaces it.
  arrival?: { person: InboxPerson; text: string } | null;
}

/** A turn on its own: nothing heard before it, a dark lens, and nothing going on. */
const ALONE: Around = { talk: [], shows: 'nothing', spokeAgoMs: null, hushed: false, busy: false, before: null, incoming: null };

export type TurnEnd =
  | { kind: 'draft'; id: string; person: InboxPerson; text: string }
  | { kind: 'answer'; person: InboxPerson | null }   // null: the answer is not about one chat
  | { kind: 'command'; command: 'scratch' | 'off_record' }
  | { kind: 'sendit' }                               // the wearer said to send the draft that waits
  | { kind: 'unsure' }                               // the wearer said something about the draft that waits that may mean send or drop
  | { kind: 'pledge' }                               // a promise was kept
  | { kind: 'asked'; person: InboxPerson; message: InboxMessage }   // asked to reply with nothing to suggest: their message is up, to be answered
  | { kind: 'nothing' };

export function toPerson(p: InboxPerson, others: number): Person {
  return { name: p.name, network: p.network, chat: p.chat, others };
}

const NOTHING: TurnEnd = { kind: 'nothing' };
const CUT_MIN = 3;
/** What his name alone asks, as a tap on a dark lens does, and the answer when nobody is waiting. */
export const WAITING = { question: 'Who is waiting on me, and what do they want?', nobody: 'Nobody is waiting on you.' } as const;
const READ = 100;
const TELL_READ = 10;
const TELL_RECENT = 6;
const REPLY_CHAT = 6;                // the chat's last messages a suggested reply is written from
const READ_WAIT_MS = 400;            // the longest a message to send waits for its chat to be read
const DAY_MS = 86_400_000;
const ANSWERS_DAYS = 7;              // their newest message is what a draft answers while it is this new
const AGAIN_WAIT_MS = 400;           // the longest a promise heard waits, once written, for the judge's reading of whether it is an open one again
const ASKED_DAYS = 30;               // with nothing to suggest, their newest message is brought up while it is this new
const SUMMARY_READ = 12;
const INBOX_CHATS = 6;
const INBOX_READ = 3;
const THREAD_BEFORE = 2;
const THREAD_AFTER = 1;
const BUBBLE_MAX = 280;
export const CONFIRM_MS = 5_000;     // confirm's answer later than this is Leave: a slow minute of the large model made 2.5 s miss sends.

/** A turn was cancelled: unwinds the work without an event. */
class Cancelled extends Error {}

function wordsOf(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

/** Words after the first that start with a capital letter, as written: maybe a name the list does not hold. */
function capitalWords(text: string): string[] {
  return wordsOf(text).slice(1)
    .map((w) => w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''))
    .filter((w) => /^\p{Lu}\p{L}+$/u.test(w));
}

/**
 * What a whisper answers, for the line under it: the last sentence of the line that asks something, with its first letter
 * in capitals ("Yes! Where did Jonas say to meet?" asks "Where did Jonas say to meet?"); the whole line when no sentence
 * can be told apart from the rest.
 */
function askingSentence(line: string): string {
  const sentences = line.trim().split(/(?<=[.!?])\s+/u).filter((x) => x !== '');
  const asks = sentences.filter((x) => x.includes('?')).at(-1);
  if (sentences.length < 2 || asks === undefined) return line;
  return asks.charAt(0).toUpperCase() + asks.slice(1);
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}

/** Whether a word is in a text as a whole word, in any letter case. */
function holdsWord(text: string, word: string): boolean {
  if (!word) return false;
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'iu').test(text);
}

function newestFirst(people: InboxPerson[]): InboxPerson[] {
  return [...people].sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));
}

function prompt(m: InboxMessage): PromptMessage {
  return { from: m.from, text: m.text, at: m.at, mine: m.mine };
}

export function bubble(m: InboxMessage): Bubble {
  const text = Array.from(m.text.replace(/\s+/g, ' ').trim()).slice(0, BUBBLE_MAX).join('').trimEnd();
  return { from: m.from, mine: m.mine, at: m.at, text };
}

/** The source of an answer, with up to two messages before it and one after it, from the chat as it was read (newest first). */
function sourceOf(m: InboxMessage, network: string, read: InboxMessage[]): Source {
  const i = read.indexOf(m);
  const older = i < 0 ? [] : read.slice(i + 1, i + 1 + THREAD_BEFORE).reverse();
  const newer = i < 0 ? [] : read.slice(Math.max(0, i - THREAD_AFTER), i).reverse();
  const thread = [...older, m, ...newer].map(bubble);
  return { from: m.from, network, at: m.at, text: m.text, mine: m.mine, thread, hit: older.length };
}

/** Words too common to tell one message from another. */
const COMMON = new Set([
  'the', 'and', 'for', 'are', 'was', 'were', 'you', 'your', 'she', 'her', 'his', 'him', 'they', 'them', 'their', 'its', 'this', 'that',
  'with', 'from', 'have', 'has', 'had', 'but', 'not', 'all', 'any', 'can', 'will', 'would', 'just', 'one', 'what', 'when', 'where',
  'who', 'how', 'did', 'does', 'about', 'there', 'then', 'than', 'out', 'our', 'yes', 'too',
]);

/** The words of a text that can tell one message from another, lower-cased. */
function telling(text: string): Set<string> {
  return new Set(
    text.toLowerCase().replace(/[’']s\b/gu, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !COMMON.has(w)),
  );
}

/**
 * The hit the answer came from: of the judge's hits, the one that shares the most telling words with the answer, so the
 * card under the tap holds what was said. On a tie, the judge's order stands.
 */
export function hitOf(hits: InboxMessage[], answer: string): InboxMessage {
  const said = telling(answer);
  let best = hits[0];
  let most = 0;
  for (const hit of hits) {
    let shared = 0;
    for (const w of telling(hit.text)) if (said.has(w)) shared++;
    if (shared > most) {
      most = shared;
      best = hit;
    }
  }
  return best;
}

/** The message of theirs a draft answers: the chat's newest, when it is theirs and at most seven days old; read newest first. */
export function answersOf(read: InboxMessage[], now: Date): Bubble | null {
  const m = read[0];
  return m && !m.mine && now.getTime() - Date.parse(m.at) <= ANSWERS_DAYS * DAY_MS ? bubble(m) : null;
}

/** Keeps a promise from being reported as unhandled while nobody awaits it yet. */
function kept<T>(p: Promise<T>): Promise<T> {
  p.catch(() => {});
  return p;
}

export class Turn {
  private readonly ctrl = new AbortController();
  private cancelled = false;
  private caught = false;                                  // a catch has been emitted
  private shown: string | null = null;                     // the chat of the person last emitted
  private picking: Promise<void> | null = null;            // a pick from a partial line, in flight
  private picked: InboxPerson | null = null;
  private matched: InboxPerson[] = [];                     // everyone the line may mean, newest first
  private readonly queried = new Set<string>();            // the queries already looked up
  private reads = new Map<string, Promise<InboxMessage[]>>();   // newest 100 of a chat, read once
  private early: { chat: string; question: string; hits: Promise<{ hits: InboxMessage[]; read: InboxMessage[] }> } | null = null;
  private ended = false;                                   // final() has been called: partial lines no longer count
  private line = '';
  private asked = '';                                      // the line without Fidget's name at the front: what the writer is given
  private waiting = false;                                 // the line was only his name
  private finalShown = false;                              // the whole line has been sent as heard
  private verb: 'ask' | 'tell' | null = null;
  private about: About = 'fact';
  private current: InboxPerson | null = null;
  private last: TurnEnd = NOTHING;
  private after: string | null;
  private latest = '';                                     // the newest words of a line still coming in
  private checked = '';                                    // the words last asked about for a question that has ended
  private checking = false;
  private asking = false;                                  // the judge's newest reading: the words so far are a question (last-rules)
  private askedOf = 0;                                     // how many words that reading was of
  private cutting = false;                                 // this turn's line is a question taken early
  private gaveBack = false;
  private whispering = false;                              // the line is a whisper: its events are only whisper, words and a quiet answer
  private worded = false;                                  // a whisper's words have gone out
  private whole = false;                                   // a whisper's quiet answer has gone out
  private following: Before | null = null;                 // the answer this line follows on from
  private overheard = false;                               // nobody spoke to him: a message with nothing to send ends dark
  private mayskip = false;                                 // a follow-up nobody asked him for: its writer may reply Skip.
  private holding = false;                                 // nothing goes out until the writer has begun: then the card comes whole
  private lastAnswer: Before | null = null;
  private changing: string | null = null;                  // the draft that waits, which this line changes
  private talkJust: TalkLine[] = [];                       // the heard lines just before this one, for a question that points at them
  private keeping: 'quiet' | 'card' | 'silent' | null = null;   // the line is a promise: overheard, asked for, or kept with no card
  private talkHeard: TalkLine[] = [];                      // the talk of the last 90 seconds before this line, for a message to send
  private answering: Bubble | null = null;                 // the message of theirs the draft answers
  private replied = false;                                 // `replying` has gone out
  private suggesting = false;                              // he proposes the words: the wearer did not say them
  private openReply = 0;                                   // the judge's reading that the line asks him to reply and leaves the words to him
  private unasked = false;                                 // his reply to a new message that just came: nobody asked, so only its draft goes out

  readonly voice: Voice;                                   // whose voice the line is in

  constructor(private readonly deps: TurnDeps, private readonly start: TurnStart) {
    this.after = start.after ?? null;
    this.voice = start.voice ?? 'self';
  }

  /** A question taken early that the judge did not read as a question: its words belong to the stretch again. */
  get declined(): boolean {
    return this.gaveBack;
  }

  /** A message is being written or rewritten for this line: the draft that waits may not be sent by voice meanwhile. */
  get writing(): boolean {
    return this.verb === 'tell' || this.changing !== null;
  }

  /** The line became a whisper. */
  get quiet(): boolean {
    return this.whispering;
  }

  /** How the line's promise is kept: overheard ('quiet'), in his card ('card'), with no card at all ('silent'); null when it is none. */
  get keeps(): 'quiet' | 'card' | 'silent' | null {
    return this.keeping;
  }

  /** The last answer this turn gave, for a line that may follow on from it. */
  get answered(): Before | null {
    return this.lastAnswer;
  }

  /** The words so far. May find the person and start reading their chat before the line ends. */
  partial(text: string): void {
    if (this.cancelled || this.ended) return;
    if (this.caught) this.emit({ t: 'heard', text, final: false });
    this.latest = text;
    this.checkCut();
    // Another voice never shows a catch, so nothing is asked of its words before they end.
    if (this.voice === 'other' || this.picking || this.picked) return;
    const candidates = candidateNames(text, this.deps.names);
    if (candidates.length === 0) return;
    this.picking = this.pickEarly(text, candidates).catch(() => {}).finally(() => { this.picking = null; });
  }

  async final(text: string): Promise<TurnEnd> {
    this.ended = true;
    const end = await this.guard(() => this.run(text));
    this.last = end;
    return end;
  }

  /** A tap on a dark lens: who is waiting on the wearer, asked as a question about the whole inbox, with nothing heard. */
  async now(): Promise<TurnEnd> {
    this.ended = true;
    const end = await this.guard(() => this.whoIsWaiting());
    this.last = end;
    return end;
  }

  /** A promise owed to the wearer: a draft that asks them for it, kept and sent as any draft is, only on a tap. */
  async nudge(pledge: Pledge): Promise<TurnEnd> {
    this.ended = true;
    const end = await this.guard(() => this.nudging(pledge));
    this.last = end;
    return end;
  }

  /**
   * A new message from this person just came to the lens: his reply to it, through the same path as a reply left to him, when the
   * chat or the talk holds one. Nobody asked, so only `replying`, `words` and the draft (with `arrived`) go out: with nothing to
   * suggest, or when the writer fails, nothing at all.
   */
  async arrival(person: InboxPerson): Promise<TurnEnd> {
    this.ended = true;
    this.unasked = true;
    const end = await this.guard(async () => {
      const around = this.start.around?.() ?? ALONE;
      this.talkHeard = around.talk90 ?? around.talk;
      this.verb = 'tell';
      this.current = person;
      const read = await this.deps.inbox.messages(person.chat, TELL_READ);
      return this.suggest(person, read);
    });
    this.last = end;
    return end.kind === 'draft' ? end : NOTHING;
  }

  /** The same line, for the next person who matched, wrapping around. */
  async other(): Promise<TurnEnd> {
    if (this.cancelled || !this.verb || !this.current || this.matched.length < 2) return this.last;
    const at = this.matched.findIndex((p) => p.chat === this.current!.chat);
    const next = this.matched[(at + 1) % this.matched.length];
    const verb = this.verb;
    const end = await this.guard(() => this.deliver(next, verb));
    this.last = end;
    return end;
  }

  cancel(): void {
    this.cancelled = true;
    this.ctrl.abort();
  }

  // ---- the steps ----

  private async pickEarly(text: string, candidates: string[]): Promise<void> {
    const people = await this.lookup(candidates.map((n) => n.split(/\s+/)[0]));
    if (this.cancelled || people.length === 0 || this.picked) return;
    this.merge(people);
    const { answers } = await this.deps.jev.ask(lineState(text, this.deps.now(), this.deps.zone, this.start.lens), partialQuestions(people));
    if (this.cancelled || this.picked) return;
    this.readAsks(answers.asks, wordsOf(text).length);
    const person = this.choose(people, answers.person);
    if (!person) return;
    this.picked = person;
    this.readOf(person.chat);
    // Another voice never shows a catch.
    if (this.start.held || (this.voice === 'self' && (noul(answers.for_fidget) ?? 0) >= BAR.early)) {
      this.emitCatch(null);
      this.emitPerson(person);
    }
    this.checkCut();
  }

  /** The judge's reading that the words so far are a question, kept when it is of at least as many words as the one before it. */
  private readAsks(answer: unknown, words: number): void {
    if (words < this.askedOf) return;
    this.askedOf = words;
    this.asking = (noul(answer) ?? 0) >= ASKS_BAR;
  }

  /**
   * Asks whether the words so far are a question, and where one that has ended ends: one call at a time, on the newest words. Only
   * what the judge reads as a question is taken early (last-rules); a message to send waits for the pause.
   */
  private checkCut(): void {
    const cut = this.start.cut;
    if (!cut || this.checking || this.cancelled || this.ended || this.latest === this.checked) return;
    const text = this.latest;
    const words = wordsOf(text);
    if (words.length < CUT_MIN) return;
    this.checked = text;
    this.checking = true;
    this.deps.jev.ask(lineState(text, this.deps.now(), this.deps.zone, this.start.lens), { cut: cutQuestion(words), asks: ASKS_QUESTION })
      .then(({ answers }) => {
        if (this.cancelled || this.ended) return;
        this.readAsks(answers.asks, words.length);
        if (!this.asking) return;
        const k = cutOf(answers.cut, words.length);
        if (k === null) return;
        const taken = words.slice(0, k);
        const question = taken.join(' ').replace(/[\s,;:-]+$/u, '');
        this.cutting = true;
        cut(taken, question);
      })
      .catch(() => {})
      .finally(() => {
        this.checking = false;
        this.checkCut();
      });
  }

  private async run(text: string): Promise<TurnEnd> {
    const line = text.trim();
    const count = wordsOf(line).length;
    if (count === 0) return this.notForFidget();
    if (this.picking) await this.picking;
    this.check();
    const around = this.start.around?.() ?? ALONE;
    // A heard line of one word is most often a fragment of speech to text: it is judged only in the wearer's voice while a draft
    // waits or a new message is on the lens, where "Send." or "Yes." may be all there is to say.
    const oneWord = this.voice === 'self' && (Boolean(around.draft) || around.incoming !== null);
    if (count < 2 && !this.start.held && !onlyName(line) && !oneWord) return this.notForFidget();
    this.talkJust = around.talk;
    this.talkHeard = around.talk90 ?? around.talk;
    if (onlyName(line)) {
      if (decide(this.signals({}, around, false, true)).act !== 'wake') return NOTHING;
      this.emit({ t: 'wake' });
      return this.whoIsWaiting();
    }
    // 6: another voice far from the wearer's conversation would end dark whatever the judge said, so it is not asked.
    if (this.voice === 'other' && !near(around.spokeAgoMs, around.shows)) return NOTHING;
    this.line = line;
    this.asked = withoutName(line);
    const follow = this.followFor(around);

    // What was heard goes to the lens only inside a catch: at once when one is already out. `finding them…` is said
    // only for a line that names someone the inbox knows: a question about the world finds nobody. A line read for what it does
    // with the draft that waits shows none until that is decided: a send or a drop lights nothing of its own.
    const candidates = candidateNames(this.asked, this.deps.names);
    if (this.caught) this.showFinal();
    if (this.start.held && !this.caught && follow === null) {
      this.emitCatch(null);
      if (!this.picked && candidates.length > 0) this.emit({ t: 'step', step: 'finding' });
    }

    // The whole line is always looked up: a half-said line's pick is only a head start, and the name may have changed.
    const queries = candidates.length > 0 ? candidates.map((n) => n.split(/\s+/)[0]) : capitalWords(this.asked);
    const fresh = [...new Set(queries)].filter((q) => !this.queried.has(q));
    if (fresh.length > 0) {
      const more = await this.lookup(fresh);
      this.check();
      this.merge(more);
    }
    // A line that names someone nobody in the inbox matches goes to the lens person only when the judge says it means them.
    const named = queries.length > 0;
    const lens = this.start.lens;
    const options = this.matched.length === 0 && lens ? [lens] : this.matched;
    // A line that names nobody, with nobody on the lens: the people named in the talk are offered, looked up beside the judge.
    const talkNames = !named && options.length === 0 ? namesInTalk(this.talkHeard, this.deps.names) : [];
    const talkPeople = talkNames.length > 0 ? kept(this.lookup(talkNames.map(firstName))) : null;

    const after = this.after;
    const questions = {
      ...judgeQuestions(options, {
        other: this.voice === 'other', before: around.before, incoming: this.incomingFor(around), draft: this.draftFor(around), sends: follow,
        ...(talkNames.length > 0 ? { talk: talkNames } : {}),
        ...(this.ownFor(around) ? { own: this.ownFor(around) } : {}),   // decides-more: his suggestion for a new message waits
      }),
      ...(after ? { continues: continuesQuestion(after) } : {}),
    };
    const state = lineState(line, this.deps.now(), this.deps.zone, lens, around);
    // A judge call can fail (seen twice in about a thousand lines). The wearer's line is asked once more; another voice's ends dark.
    const judging = this.deps.jev.ask(state, questions).catch((err: unknown) => {
      if (this.voice !== 'self' || this.cancelled || !(err instanceof JevError)) throw err;
      return this.deps.jev.ask(state, questions);
    });
    // The judge read the words as a question while they came in: the chat is searched beside the judge's call.
    if (this.picked && this.asking) {
      const chat = this.picked.chat;
      this.early = { chat, question: line, hits: kept(this.scan(chat, line)) };
    }
    const { answers } = await judging;
    this.check();
    this.openReply = noul(answers.open_reply) ?? 0;
    this.deps.judged?.({
      named: noul(answers.named), for_fidget: noul(answers.for_fidget), answerable: noul(answers.answerable),
      same_talk: noul(answers.same_talk), follows: noul(answers.follows),
    });
    if (after && (noul(answers.continues) ?? 0) >= BAR.judge) {
      // The line carries on the question taken just before it: the whole stretch is asked again.
      this.after = null;
      this.finalShown = false;
      return this.run(`${after} ${line}`);
    }

    // While the draft that waits may be sent or dropped by voice, the judge screens the line for both, and over a screen the large
    // model decides, with the talk in front of it. Whatever it says, nothing else is shown first.
    const screened = follow !== null && ((noul(answers.sends) ?? 0) >= SCREEN.sends || (noul(answers.drops) ?? 0) >= SCREEN.drops);
    const said = screened ? await this.confirm(around) : undefined;
    this.check();
    const followup = said === 'send' && around.sendable !== true ? 'leave' : said;   // 'ask' goes on: the lens asks, and a tap still sends

    const chosen = talkPeople ? await this.fromTalk(answers.person, talkNames, talkPeople) : this.choose(options, answers.person);
    this.check();
    const stranger = named && this.matched.length === 0 && chosen === null;
    const act = decide({
      ...this.signals(answers, around, chosen !== null || this.matched.length > 0, false, stranger),
      ...(follow !== null ? { sendable: around.sendable === true } : {}), ...(followup ? { followup } : {}),
      ...(this.ownFor(around) ? { arrival: true } : {}),
    });
    if (this.cutting && act.act !== 'messages' && act.act !== 'world' && act.act !== 'follow') {
      this.gaveBack = true;   // only a question is taken early: anything else waits for the pause
      return NOTHING;
    }
    if (act.act === 'sendit') return { kind: 'sendit' };   // the session sends `sendit` for the draft, and nothing else goes out
    if (act.act === 'unsure') return { kind: 'unsure' };   // the session sends `unsure` for the draft: the lens asks, nothing else
    if (act.act === 'dark' || act.act === 'wake') return this.notForFidget();
    if (act.act === 'command') return { kind: 'command', command: act.command };
    if (act.act === 'pledge') return this.pledge(act.quiet, around, act.tie === true);
    this.overheard = act.act === 'tell' || act.act === 'messages' || act.act === 'follow' ? act.overheard : false;
    // Just after an answer, the judge reads a remark of the wearer's in its light ("I finally booked the flights for March."
    // after "Fidget, what did I miss?"): an overheard question about his messages may then be no question at all.
    const lately = around.before !== null;
    const overheardAsk = act.act === 'messages' && act.overheard && !act.quiet && lately;
    this.mayskip = (act.act === 'follow' && act.overheard) || overheardAsk;
    // Overheard, a follow-up in the card, a message to write, or a question just after an answer may come to nothing (a
    // remark, no words to send, nothing found): it lights nothing until its writer has begun.
    if (!this.caught && ((act.act === 'follow' && act.overheard && !act.quiet) || (act.act === 'tell' && act.overheard) || overheardAsk)) this.holding = true;
    // A catch already on the lens keeps the line in the card.
    if (act.act !== 'tell' && act.quiet && !this.caught) {
      if (this.start.whisper && !(await this.start.whisper())) return NOTHING;
      this.check();
      this.whispering = true;
    }
    if (act.act === 'world') return this.chat();
    if (act.act === 'follow') return this.follow(around.before!);

    const verb = act.act === 'tell' ? 'tell' : 'ask';
    if (act.act === 'messages') this.about = act.about;
    // The answer to the new message on the lens goes to its writer, whoever else the line may sound like.
    const reply = act.act === 'tell' && act.reply === true ? around.incoming?.person ?? around.arrival?.person ?? null
      : act.act === 'tell' && act.edit === true ? around.draft?.person ?? null : null;
    if (act.act === 'tell' && act.edit === true) this.changing = around.draft?.text ?? null;
    const person = reply ?? chosen ?? this.picked ?? newestFirst(this.matched)[0] ?? (named ? null : lens);
    // What is new, asked of him with nobody named ("Fidget, anything new?"), is what is new in the whole inbox.
    if (this.about === 'summary' && !person && act.act === 'messages' && !act.overheard) this.about = 'inbox';
    if (this.about === 'inbox') return this.inbox();
    // About promises, unless it names someone the open promises do not hold: then their messages say ("How much do I owe Sophia?").
    if (this.about === 'promises') {
      const held = (p: Pledge) => (person !== null && p.person?.chat === person.chat) || (p.name !== null && holdsWord(this.asked, firstName(p.name)));
      if (!named || (this.deps.pledges?.() ?? []).some(held)) return this.promises();
      this.about = 'fact';
    }
    if (!person) {
      if (act.overheard) return this.notForFidget();   // nobody to look in, and nobody spoke to him: dark, with no word
      this.emitCatch(verb);
      this.emit(stranger ? { t: 'notfound', person: null, name: queries[0] } : { t: 'notfound', person: null });
      return NOTHING;
    }
    this.verb = verb;
    return this.deliver(person, verb);
  }

  /** The person named in the talk whom the judge picked at the bar or over, as the inbox has them. */
  private async fromTalk(answer: unknown, names: string[], people: Promise<InboxPerson[]>): Promise<InboxPerson | null> {
    const c = choice(answer);
    const name = c && c.p >= BAR.pick ? names.find((n) => talkKey(n) === c.choice) : undefined;
    if (name === undefined) return null;
    const found = await people;
    return found.find((p) => p.name === name) ?? found.find((p) => firstName(p.name) === firstName(name)) ?? null;
  }

  /** The new message on the lens, for the judge: only for a line in the wearer's voice, since no other voice may answer it. */
  private incomingFor(around: Around): { name: string; text: string } | null {
    return this.voice === 'self' && around.incoming ? { name: around.incoming.person.name, text: around.incoming.text } : null;
  }

  /** The draft that waits, for the judge: only for a line in the wearer's voice, since no other voice may change it. */
  private draftFor(around: Around): { name: string; text: string } | null {
    return this.voice === 'self' && around.draft ? { name: around.draft.person.name, text: around.draft.text } : null;
  }

  /**
   * While his suggestion for a new message waits: the message and the suggestion, for the judge to read whether the line is the
   * wearer's own answer to it. Only the wearer's line: no other voice may write.
   */
  private ownFor(around: Around): { name: string; text: string; draft: string } | null {
    const a = around.arrival;
    return this.voice === 'self' && a && around.draft ? { name: a.person.name, text: a.text, draft: around.draft.text } : null;
  }

  /** The draft that waits, for the judge to read whether the line sends or drops it: only the wearer's line, only while it may be. */
  private followFor(around: Around): { name: string; text: string } | null {
    return around.sendable !== undefined ? this.draftFor(around) : null;
  }

  /**
   * What the wearer's line does with the draft that waits, read by the large model with the draft, the talk of the last 90
   * seconds by voice and the time: send it, drop it, ask (it may mean either), or leave it. A failed answer, or one later than
   * CONFIRM_MS, leaves it.
   */
  private async confirm(around: Around): Promise<'send' | 'drop' | 'ask' | 'leave'> {
    const draft = around.draft;
    if (!draft || this.voice !== 'self') return 'leave';
    const now = this.deps.now();
    const talk: PromptHeard[] = (around.talk90 ?? around.talk).map((l) => ({
      who: l.who === 'self' ? 'wearer' : 'other', text: l.text, secs: Math.max(0, Math.round((now.getTime() - l.at) / 1000)),
    }));
    const ctrl = new AbortController();
    const stop = () => ctrl.abort();
    this.ctrl.signal.addEventListener('abort', stop, { once: true });
    const after = this.deps.after ?? ((ms: number, fn: () => void) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); });
    let cancel: () => void = () => {};
    const late = new Promise<null>((resolve) => { cancel = after(CONFIRM_MS, () => resolve(null)); });
    try {
      const result = await Promise.race([
        this.deps.writer.write({
          kind: 'confirm', said: this.line, to: draft.person.name, network: draft.person.network, draft: draft.text, talk, now: now.toISOString(),
        }, () => {}, ctrl.signal),
        late,
      ]);
      if (!result || !result.ok) return 'leave';
      const word = result.text.trim().toLowerCase().replace(/[^\p{L}]/gu, '');
      return word === 'send' ? 'send' : word === 'drop' ? 'drop' : word === 'ask' ? 'ask' : 'leave';
    } finally {
      cancel();
      ctrl.abort();
      this.ctrl.signal.removeEventListener('abort', stop);
    }
  }

  /** The judge's answers and what the code knows, as the rule takes them. */
  private signals(answers: Record<string, unknown>, around: Around, person: boolean, nameAlone = false, stranger = false): Signals {
    return {
      answers, voice: this.voice, held: this.start.held, nameAlone, saysName: saysName(this.line), person, stranger,
      shows: around.shows, spokeAgoMs: around.spokeAgoMs, hushed: around.hushed, busy: around.busy,
      follow: around.before ? (around.before.quiet ? 'whisper' : 'card') : null,
      incoming: this.incomingFor(around) !== null,
      drafting: this.draftFor(around) !== null,
    };
  }

  /** A line that follows on from the answer before it: asked of the same chat, the inbox, or what Fidget knows, with that question and answer. */
  private async follow(before: Before): Promise<TurnEnd> {
    this.following = before;
    if (before.tell) {
      // The words for the message he asked for: only from the wearer, and only in a card, since a whisper sends nothing.
      if (this.voice !== 'self' || this.whispering || !before.person) return NOTHING;
      this.verb = 'tell';
      return this.deliver(before.person, 'tell');
    }
    if (before.person) {
      this.verb = 'ask';
      return this.deliver(before.person, 'ask');
    }
    if (before.topic === 'promises') return this.promises();
    return before.topic === 'inbox' ? this.inbox() : this.chat();
  }

  /**
   * A promise heard: written down by the writer, which may still say Skip., and kept. Overheard, its events are exactly
   * `pledging`, its `words`, then `pledge`; asked for, the same in his card; hushed, only the `pledge`, with no card of its own.
   */
  private async pledge(quiet: boolean, around: Around, tie: boolean): Promise<TurnEnd> {
    this.keeping = this.caught || !quiet ? 'card' : around.hushed ? 'silent' : 'quiet';
    // Whether it is an open promise again is asked of the judge while the card types, and waited for at most AGAIN_WAIT_MS after.
    const open = this.deps.pledges?.() ?? [];
    const again = againOf(this.deps, open, { from: 'talk', wearer: this.voice === 'self', said: this.asked });
    const result = await this.write({
      kind: 'pledge', said: this.asked, voice: this.voice === 'self' ? 'wearer' : 'other', from: 'talk', to: null,
      talk: around.talk.map((l) => ({ who: l.who === 'self' ? 'wearer' : 'other', text: l.text })), now: this.deps.now().toISOString(), names: this.deps.names,
      ...(tie && this.voice !== 'self' ? { tie: true as const } : {}),
    });
    this.check();
    if (!result.ok && result.why !== 'skipped' && this.keeping === 'card') return this.failed(result.why, null);
    const pledge = result.ok
      ? await makePledge(
        { ...this.deps, open: () => this.deps.pledges?.() ?? [] }, result.text, { from: 'talk', wearer: this.voice === 'self', other: null, at: this.deps.now() },
        this.inTime(again, AGAIN_WAIT_MS),
      )
      : null;
    this.check();
    if (!pledge) return this.notForFidget();
    this.emit({ t: 'pledge', pledge, quiet: this.keeping !== 'card' });
    return { kind: 'pledge' };
  }

  /** A question about the open promises: answered from them alone, with nothing read. */
  private async promises(): Promise<TurnEnd> {
    this.emitCatch('ask');
    this.emit({ t: 'step', step: 'writing' });
    const open = (this.deps.pledges?.() ?? []).map(({ text, mine, name, due, at }) => ({ text, mine, name, due, at }));
    const result = await this.write({ kind: 'promises', question: this.asked, now: this.deps.now().toISOString(), open });
    if (!result.ok) return this.failed(result.why, null);
    this.answer(result.text, null, null, 'promises', null);
    return { kind: 'answer', person: null };
  }

  private async nudging(pledge: Pledge): Promise<TurnEnd> {
    const said = pledge.person;
    const person = said ? (await this.deps.inbox.people(firstName(said.name))).find((p) => p.chat === said.chat) ?? null : null;
    this.check();
    this.emitCatch('tell');
    if (!person) {
      this.emit({ t: 'notfound', person: null });
      return NOTHING;
    }
    this.verb = 'tell';
    this.current = person;
    this.emitPerson(person);
    this.emit({ t: 'step', step: 'writing' });
    const recent = (await this.deps.inbox.messages(person.chat, TELL_READ)).slice(0, TELL_RECENT).reverse().map(prompt);
    this.check();
    const result = await this.write({
      kind: 'nudge', to: person.name, network: person.network, promise: pledge.text, said: pledge.at, now: this.deps.now().toISOString(), recent,
    });
    if (!result.ok) return this.failed(result.why, person);
    const id = this.deps.newId();
    this.emit({ t: 'draft', id, person: wirePerson(person), text: result.text });
    return { kind: 'draft', id, person, text: result.text };
  }

  /** Steps 5 to 8: show the person, then write the draft or find and write the answer. */
  private async deliver(person: InboxPerson, verb: 'ask' | 'tell'): Promise<TurnEnd> {
    this.current = person;
    this.emitCatch(verb);
    this.emitPerson(person);
    if (verb === 'tell') return this.tell(person);
    return this.about === 'summary' ? this.summary(person) : this.ask(person);
  }

  /** His name alone, or a tap on a dark lens: who is waiting on the wearer, answered as a question about the whole inbox, with no heard line. */
  private whoIsWaiting(): Promise<TurnEnd> {
    this.waiting = true;
    this.finalShown = true;
    this.line = WAITING.question;
    this.asked = WAITING.question;
    return this.inbox();
  }

  /** A question about the inbox as a whole: the most recent chats, a few messages each, and no person first. */
  private async inbox(): Promise<TurnEnd> {
    this.emitCatch('ask');
    this.emit({ t: 'step', step: 'reading' });
    const recent = await this.deps.inbox.recent(INBOX_CHATS);
    this.check();
    const reads = await Promise.all(recent.map((p) => this.deps.inbox.messages(p.chat, INBOX_READ)));
    this.check();
    const chats = recent.map((person, i) => ({ person, read: reads[i] })).filter((c) => c.read.length > 0);
    if (this.waiting && !chats.some((c) => c.person.unread > 0)) {
      const text = this.withDue(WAITING.nobody);
      this.emit({ t: 'words', text });
      this.answer(text, null, null, 'inbox', null);
      return { kind: 'answer', person: null };
    }
    if (chats.length === 0) {
      this.emit({ t: 'notfound', person: null });
      return NOTHING;
    }

    this.emit({ t: 'step', step: 'writing' });
    const result = await this.write({
      kind: 'inbox', question: this.asked, now: this.deps.now().toISOString(),
      chats: chats.map(({ person, read }) => ({
        name: person.name, network: person.network, lastAt: person.lastAt, unread: person.unread, messages: [...read].reverse().map(prompt),
      })),
      ...this.beforeJob(),
      ...this.skipJob(),
    });
    if (!result.ok) return this.failed(result.why, null);

    const { person, read } = chats.find((c) => holdsWord(result.text, firstName(c.person.name))) ?? chats[0];
    const best = read.find((m) => !m.mine) ?? read[0];
    const text = this.waiting ? this.withDue(result.text) : result.text;
    if (text !== result.text) this.emit({ t: 'words', text });
    this.answer(text, toPerson(person, 0), sourceOf(best, person.network, read), 'inbox', null);
    return { kind: 'answer', person };
  }

  /** A question that is not about the wearer's messages: Claude answers from what it knows, and nothing is read. A whisper's writer may skip it. */
  private async chat(): Promise<TurnEnd> {
    this.emitCatch('ask');
    this.emit({ t: 'step', step: 'writing' });
    const kind = this.whispering ? 'whisper' : 'chat';
    const result = await this.write(kind === 'whisper'
      ? { kind, question: this.asked, now: this.deps.now().toISOString(), ...this.beforeJob(), ...this.talkJob() }
      : { kind, question: this.asked, now: this.deps.now().toISOString(), ...this.beforeJob(), ...this.skipJob(), ...this.talkJob() });
    if (!result.ok) return this.failed(result.why, null);
    this.answer(result.text, null, null, 'world', null);
    return { kind: 'answer', person: null };
  }

  /** What is new with one person: their newest messages, with no scan. */
  private async summary(person: InboxPerson): Promise<TurnEnd> {
    this.emit({ t: 'step', step: 'reading' });
    const early = this.reads.get(person.chat);
    const read = (await (early ?? this.deps.inbox.messages(person.chat, SUMMARY_READ))).slice(0, SUMMARY_READ);
    this.check();
    if (read.length === 0) {
      this.emit({ t: 'notfound', person: this.personEvent(person) });
      return NOTHING;
    }

    this.emit({ t: 'step', step: 'writing' });
    const result = await this.write({
      kind: 'summary', question: this.asked, who: person.name, network: person.network, now: this.deps.now().toISOString(),
      messages: [...read].reverse().map(prompt), ...this.skipJob(),
    });
    if (!result.ok) return this.failed(result.why, person);

    const best = read.find((m) => !m.mine) ?? read[0];
    this.answer(result.text, this.personEvent(person), sourceOf(best, person.network, read), 'person', person);
    return { kind: 'answer', person };
  }

  private async tell(person: InboxPerson): Promise<TurnEnd> {
    // On `other`, the next person's draft answers their own message.
    this.answering = null;
    this.replied = false;
    this.suggesting = false;
    this.emit({ t: 'step', step: 'writing' });
    const reading = kept(this.reads.get(person.chat) ?? this.deps.inbox.messages(person.chat, TELL_READ));
    // The judge read whether the line asks him to reply and leaves what to say to him ("Reply to Mia.", "Get back to Sophia.").
    if (this.changing === null && this.openReply >= READS.open_reply) return this.suggest(person, await reading);
    // The chat is read beside the writer: a read later than READ_WAIT_MS leaves the message without it, and without what it answers.
    const read = await this.inTime(reading, READ_WAIT_MS);
    this.check();
    this.answering = read ? answersOf(read, this.deps.now()) : null;
    const recent = (read ?? []).slice(0, TELL_RECENT).reverse().map(prompt);
    const talk = this.talkHeard.length === 0 ? {} : { talk: this.promptTalk(this.talkHeard) };
    if (this.changing !== null) return this.change(person, { kind: 'tell', said: this.asked, to: person.name, network: person.network, recent, draft: this.changing, ...talk }, this.changing);
    const job: WriteJob = { kind: 'tell', said: this.asked, to: person.name, network: person.network, recent, ...talk };
    const result = await this.write(job);
    if (!result.ok && result.why === 'empty') return this.nothingToSend(person);
    if (!result.ok) return this.failed(result.why, person);
    const id = this.deps.newId();
    this.emit(this.draftEvent(id, person, result.text));
    return { kind: 'draft', id, person, text: result.text };
  }

  /**
   * Asked to reply with nothing said about what to say: he writes the reply from the chat and the talk. With nothing to go on,
   * their newest message of the last 30 days comes up as asked, to be answered; with none, he asks what to tell them.
   */
  private async suggest(person: InboxPerson, read: InboxMessage[]): Promise<TurnEnd> {
    this.check();
    this.answering = answersOf(read, this.deps.now());
    this.suggesting = true;
    const result = await this.write({
      kind: 'reply', said: this.asked, to: person.name, network: person.network, chat: read.slice(0, REPLY_CHAT).reverse().map(prompt),
      talk: this.promptTalk(this.talkHeard), now: this.deps.now().toISOString(),
    });
    this.check();
    if (result.ok) {
      const id = this.deps.newId();
      this.emit(this.draftEvent(id, person, result.text));
      return { kind: 'draft', id, person, text: result.text };
    }
    if (result.why !== 'empty') return this.failed(result.why, person);
    const theirs = read.find((m) => !m.mine);
    if (theirs && this.deps.now().getTime() - Date.parse(theirs.at) <= ASKED_DAYS * DAY_MS) {
      // Her message is a card of its own: what was held back stays back.
      this.holding = false;
      this.out({ t: 'incoming', person: toPerson(person, 0), message: bubble(theirs), gist: null, asked: true });
      return { kind: 'asked', person, message: theirs };
    }
    this.overheard = false;   // only a request to reply, so it was spoken to him, whoever heard it
    return this.nothingToSend(person);
  }

  /** A draft, with the message of theirs it answers and whether he proposed its words. */
  private draftEvent(id: string, person: InboxPerson, text: string): ServerEvent {
    return {
      t: 'draft', id, person: this.personEvent(person), text,
      ...(this.answering ? { answers: this.answering } : {}), ...(this.suggesting ? { suggested: true as const } : {}),
    };
  }

  /** What a promise resolves to, or null when it takes longer than ms; its failure counts only while it is waited for. */
  private inTime<T>(p: Promise<T>, ms: number): Promise<T | null> {
    const after = this.deps.after ?? ((wait: number, fn: () => void) => { const h = setTimeout(fn, wait); return () => clearTimeout(h); });
    return new Promise<T | null>((resolve, reject) => {
      const stop = after(ms, () => resolve(null));
      p.then((v) => { stop(); resolve(v); }, (err: unknown) => { stop(); reject(err); });
    });
  }

  private promptTalk(talk: TalkLine[]): PromptTalk[] {
    return talk.map((l) => ({ who: l.who === 'self' ? 'wearer' : 'other', text: l.text }));
  }

  /**
   * The draft that waits, written again with the wearer's change. It is written whole before any of it is shown, and the judge
   * reads whether it is the old draft with that change made, nothing else lost, and a message rather than the change itself
   * ("Make it twenty minutes." written back, or "I need a lift home." for "I'll bring a salad." and "Oh, and say I need a lift
   * home."). Under its bar, or when the judge fails, the writer is asked once more, and failing that the old draft stays as it
   * was. Overheard, nothing of the turn went out, so it is still on the lens; held, its card took the lens, so the old draft
   * comes back to it.
   */
  private async change(person: InboxPerson, job: Extract<WriteJob, { kind: 'tell' }>, old: string): Promise<TurnEnd> {
    for (let tries = 0; tries < 2; tries++) {
      const result = await this.deps.writer.write(job, () => {}, this.ctrl.signal);
      this.check();
      if (result.ok && (await this.rewritten(person, old, result.text))) return this.showDraft(person, result.text, true);
    }
    return this.holding ? NOTHING : this.showDraft(person, old, false);
  }

  /** The judge's reading of a draft written again: the change made, nothing else lost, and a message. A failed call is a no. */
  private async rewritten(person: InboxPerson, old: string, written: string): Promise<boolean> {
    const { state, questions } = rewriteCheck(person.name, old, this.asked, written, this.deps.now(), this.deps.zone);
    const read = await this.deps.jev.ask(state, questions).then(({ answers }) => noul(answers.rewritten), (err: unknown) => {
      if (!(err instanceof JevError)) throw err;
      return null;
    });
    this.check();
    return (read ?? 0) >= READS.rewritten;
  }

  private showDraft(person: InboxPerson, text: string, worded: boolean): TurnEnd {
    if (worded) this.emit({ t: 'words', text });
    const id = this.deps.newId();
    this.emit(this.draftEvent(id, person, text));
    return { kind: 'draft', id, person, text };
  }

  private async ask(person: InboxPerson): Promise<TurnEnd> {
    this.emit({ t: 'step', step: 'reading' });
    const early = this.early?.chat === person.chat && this.early.question === this.line ? this.early.hits : null;
    let { hits, read } = await (early ?? this.scan(person.chat, this.line));
    this.check();
    if (hits.length === 0) {
      this.emit({ t: 'step', step: 'further' });
      const oldest = read.at(-1);
      const older = oldest ? await this.deps.inbox.messages(person.chat, READ, oldest.at) : [];
      this.check();
      read = older;
      hits = await this.scanMessages(older, person);
      this.check();
    }
    if (hits.length === 0) {
      this.emit({ t: 'notfound', person: this.personEvent(person) });
      return NOTHING;
    }

    this.emit({ t: 'step', step: 'writing' });
    const chosen = new Map<string, InboxMessage>();
    for (const hit of hits) {
      const before = read[read.indexOf(hit) + 1];
      if (before) chosen.set(before.id, before);
      chosen.set(hit.id, hit);
    }
    const messages = [...chosen.values()].sort((a, b) => a.at.localeCompare(b.at)).map(prompt);
    const result = await this.write({ kind: 'ask', question: this.asked, who: person.name, network: person.network, messages, ...this.beforeJob(), ...this.skipJob() });
    if (!result.ok) return this.failed(result.why, person);

    this.answer(result.text, this.personEvent(person), sourceOf(hitOf(hits, result.text), person.network, read), 'person', person);
    return { kind: 'answer', person };
  }

  // ---- helpers ----

  /** Looks the queries up in parallel; everyone found, once each, newest first. */
  private async lookup(queries: string[]): Promise<InboxPerson[]> {
    for (const q of queries) this.queried.add(q);
    const found = await Promise.all([...new Set(queries)].map((q) => this.deps.inbox.people(q)));
    const byChat = new Map<string, InboxPerson>();
    for (const p of found.flat()) if (!byChat.has(p.chat)) byChat.set(p.chat, p);
    return newestFirst([...byChat.values()]);
  }

  /** Adds people to everyone the line may mean, once each, newest first. */
  private merge(people: InboxPerson[]): void {
    const byChat = new Map(this.matched.map((p) => [p.chat, p] as const));
    for (const p of people) if (!byChat.has(p.chat)) byChat.set(p.chat, p);
    this.matched = newestFirst([...byChat.values()]);
  }

  /** The person a choice answer picks at the bar or over, if it is one of these people. */
  private choose(people: InboxPerson[], answer: unknown): InboxPerson | null {
    const c = choice(answer);
    if (!c || c.p < BAR.pick || c.choice === 'none') return null;
    return people.find((p) => personKey(p) === c.choice) ?? null;
  }

  private readOf(chat: string): Promise<InboxMessage[]> {
    let read = this.reads.get(chat);
    if (!read) {
      read = kept(this.deps.inbox.messages(chat, READ));
      this.reads.set(chat, read);
    }
    return read;
  }

  private async scan(chat: string, question: string): Promise<{ hits: InboxMessage[]; read: InboxMessage[] }> {
    const read = await this.readOf(chat);
    const person = this.matched.find((p) => p.chat === chat) ?? this.picked ?? this.start.lens;
    return { hits: await this.scanMessages(read, person, question), read };
  }

  private async scanMessages(messages: InboxMessage[], person: InboxPerson | null, question = this.line): Promise<InboxMessage[]> {
    if (messages.length === 0) return [];
    const { answers } = await this.deps.jev.ask(scanState(question, this.deps.now(), this.deps.zone), scanQuestions(messages, person?.name ?? '', this.deps.zone));
    return topHits(answers, messages);
  }

  private write(job: WriteJob): Promise<WriteResult> {
    // decides-more: the reply he suggests for a new message nobody asked about says so to its writer.
    const told = this.unasked && job.kind === 'reply' ? { ...job, arrived: true as const } : job;
    return this.deps.writer.write(told, (soFar) => this.emit({ t: 'words', text: soFar }), this.ctrl.signal);
  }

  /** Sends an answer, and keeps it for a line that may follow on from it. */
  private answer(text: string, person: Person | null, source: Source | null, topic: Before['topic'], about: InboxPerson | null): void {
    this.emit({ t: 'answer', text, person, source });
    this.lastAnswer = { question: this.asked, answer: text, quiet: this.whispering, topic, person: about };
  }

  /**
   * The wearer gave no words to send. Spoken to him, he asks for them, in a card that cannot be sent, and the wearer's next
   * words become the message. Overheard, nothing at all.
   */
  private nothingToSend(person: InboxPerson): TurnEnd {
    this.check();
    if (this.overheard) return this.notForFidget();
    this.answer(`What should I tell ${firstName(person.name)}?`, this.personEvent(person), null, 'person', person);
    this.lastAnswer = { ...this.lastAnswer!, tell: true };
    return { kind: 'answer', person };
  }

  /** The home card's answer, ending with what is due today or overdue. */
  private withDue(text: string): string {
    const due = dueLine(this.deps.pledges?.() ?? [], this.deps.now(), this.deps.zone);
    return due ? `${text} ${due}` : text;
  }

  /** For the writer of a follow-up nobody asked him for: it may skip a line that asks nothing of him. */
  private skipJob(): { overheard?: true } {
    return this.mayskip ? { overheard: true } : {};
  }

  /** For the writer of a question about anything: the talk just before it, by voice. */
  private talkJob(): { talk?: PromptTalk[] } {
    return this.talkJust.length === 0 ? {} : { talk: this.talkJust.map((l) => ({ who: l.who === 'self' ? 'wearer' : 'other', text: l.text })) };
  }

  /** For the writer of a line that follows on: the question and answer before it. */
  private beforeJob(): { before?: { question: string; answer: string } } {
    return this.following ? { before: { question: this.following.question, answer: this.following.answer } } : {};
  }

  private failed(why: Extract<WriteResult, { ok: false }>['why'], person: InboxPerson | null): TurnEnd {
    this.check();
    if (why === 'skipped' || why === 'empty') return NOTHING;   // a whisper he was not sure of, a remark: nothing at all
    if (why === 'declined') this.emit({ t: 'dismiss', why: 'declined' });
    else if (why === 'notfound') this.emit({ t: 'notfound', person: person && this.personEvent(person) });
    else this.emit({ t: 'error', kind: 'engine' });
    return NOTHING;
  }

  private notForFidget(): TurnEnd {
    if (this.caught) {
      this.whole = true;
      this.emit({ t: 'dismiss', why: 'not_for_fidget' });
    } else if (this.worded && !this.whole) {
      // A promise's words are out with no card before them: closed once, as a whisper's are.
      this.whole = true;
      this.out({ t: 'dismiss', why: 'not_for_fidget' });
    }
    return NOTHING;
  }

  private personEvent(p: InboxPerson): Person {
    return toPerson(p, this.matched.filter((m) => m.chat !== p.chat).length);
  }

  private emitCatch(kind: 'tell' | 'ask' | null): void {
    this.caught = true;
    this.emit({ t: 'catch', kind });
    this.showFinal();
  }

  /** The whole line, once per turn, right after a catch. */
  private showFinal(): void {
    if (!this.line || this.finalShown) return;
    this.finalShown = true;
    this.emit({ t: 'heard', text: this.line, final: true });
  }

  private emitPerson(p: InboxPerson): void {
    if (this.shown === p.chat) return;
    this.shown = p.chat;
    this.emit({ t: 'person', person: this.personEvent(p) });
  }

  private emit(e: ServerEvent): void {
    if (this.holding) {
      // Held back until the writer has begun: then the catch, the line and the person come first, as one card.
      if (e.t !== 'words' && e.t !== 'draft' && e.t !== 'answer') return;
      this.holding = false;
      this.out({ t: 'catch', kind: this.verb === 'tell' ? 'tell' : 'ask' });
      if (this.line) {
        this.finalShown = true;
        this.out({ t: 'heard', text: this.line, final: true });
      }
      if (this.current) this.out({ t: 'person', person: this.personEvent(this.current) });
    }
    if ((e.t === 'words' || e.t === 'draft') && this.answering && !this.replied && this.current) {
      // The message the draft answers comes once, right before the draft's first words.
      this.replied = true;
      this.out({ t: 'replying', person: this.personEvent(this.current), message: this.answering });
    }
    if (this.keeping !== null) {
      // A promise's words come after `pledging`; overheard or hushed, nothing else of the turn goes out.
      if (e.t === 'words') {
        if (this.keeping === 'silent') return;
        if (!this.worded) this.out({ t: 'pledging', said: this.asked });
        this.worded = true;
      }
      if (e.t === 'pledge') this.whole = true;
      if (e.t === 'words' || e.t === 'pledge' || this.keeping === 'card') this.out(e);
      return;
    }
    if (!this.whispering) {
      this.out(e);
      return;
    }
    // A whisper's events are exactly `whisper`, then `words`, then `answer` with quiet: nothing else of the turn goes out.
    if (e.t !== 'words' && e.t !== 'answer') return;
    if (!this.worded) {
      this.out({ t: 'whisper', asked: askingSentence(this.asked) });
      this.out(e.t === 'words' ? e : { t: 'words', text: e.text });
      this.worded = true;
      if (e.t === 'words') return;
    } else if (e.t === 'words') {
      this.out(e);
      return;
    }
    if (e.t === 'answer') {
      this.whole = true;
      this.out({ ...e, quiet: true });
    }
  }

  /** Every event leaves through here, and none once the turn is stopped: the session may stop it at its first. */
  private out(e: ServerEvent): void {
    if (this.cancelled) return;
    if (this.unasked) {
      // His reply to a new message nobody asked about: the message it answers, its words and the draft, and, while he looks in
      // someone else's chat for it, that he looks (the lens says so under the new message); nothing else.
      if (e.t === 'draft') this.deps.emit({ ...e, arrived: true });
      else if (e.t === 'replying' || e.t === 'words' || (e.t === 'step' && e.step === 'looking')) this.deps.emit(e);
      return;
    }
    this.deps.emit(e);
  }

  private check(): void {
    if (this.cancelled) throw new Cancelled();
  }

  /** Runs a step, turns what it throws into one event and an end of nothing, and closes a whisper left without its answer. */
  private async guard(step: () => Promise<TurnEnd>): Promise<TurnEnd> {
    try {
      const end = await step();
      return this.cancelled ? NOTHING : end;
    } catch (err) {
      return this.caughtError(err);
    } finally {
      // A whisper whose words are out and that ends with no answer is closed, so the lens is not left holding them.
      if (this.worded && !this.whole) {
        this.whole = true;
        this.out({ t: 'dismiss', why: 'not_for_fidget' });
      }
    }
  }

  /** What a step threw, as one event and an end of nothing. */
  private caughtError(err: unknown): TurnEnd {
    if (this.cancelled || err instanceof Cancelled) return NOTHING;
    if (!this.caught && !this.start.held) return NOTHING;   // a spoken line that may not have been for Fidget never takes the lens
    if (err instanceof InboxError) {
      const kind = err.kind === 'key' || err.kind === 'scope' ? 'chesly_key' : err.kind === 'plan' ? 'chesly_plan' : 'chesly_down';
      this.emit({ t: 'error', kind });
    } else {
      this.emit({ t: 'error', kind: 'engine' });   // a JevError, or anything unexpected
    }
    return NOTHING;
  }
}
