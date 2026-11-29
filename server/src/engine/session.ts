// One glasses session: reads the client's messages, runs one turn at a time, holds the draft
// that waits, and sends it only when the client says `send`.

import { DRAFT_LENS_MS, LIFE_MS, PROTOCOL_VERSION, parseClientMessage, readMs, whisperMs, type Bubble, type ClientMessage, type Does, type Note, type Pledge, type ServerEvent } from '@fidget/shared';
import { createCheslyInbox } from '../inbox/chesly';
import { createSampleInbox } from '../inbox/sample';
import { InboxError, type Added, type Arrival, type Arrive, type Delivery, type Inbox, type InboxMessage, type InboxPerson } from '../inbox/types';
import { createJev } from '../jev/client';
import { onlyName, type Shows } from '../jev/questions';
import { keyterms, openScribe, type Connect, type SttOptions } from '../stt/scribe';
import { createWriter, type AnthropicLike } from '../writer/claude';
import { readCarry, writeCarry, type Handover } from './carry';
import { Ear } from './ear';
import { Reading } from './reading';
import { personFor, pledgeInMessage, type ReadMessage } from './keep';
import { restAfter } from './stretch';
import { Talk, type TalkLine, type Voice } from './talk';
import { Turn, bubble, toPerson, type Around, type Before, type TurnDeps, type TurnEnd } from './turn';
import { VoiceCheck, type Sounds } from './voice';
import { keyId, type Memory } from '../memory/memory';
import type { Heard } from '../memory/notes';
import type { KeptVoice, Prints } from '../memory/prints';
import { GROW_BAR, cosine, foldsInto, isWearer, joined, linePrint, notWearer, tell, type Embed, type LinePrint } from './voiceprint';
import { FOLLOW_MS, HUSH_MS, WHISPER_GAP_MS } from './world';
import { Live } from '../live/live';
import type { Place } from '../live/place';
import { counted, unsent } from '../meter';
import { REST_MS, isRefused, refusedStatus, restingStream, watchRefusal } from '../rest';
import { speedOf, type UsageSink } from '../usage';

export interface SessionDeps {
  anthropic: AnthropicLike; jevKey: string; fetch: typeof fetch;
  emit: (e: ServerEvent) => void; now: () => Date;
  setTimer: (fn: () => void, ms: number) => unknown; clearTimer: (h: unknown) => void;
  newId: () => string;
  sampleOff: boolean; callBudget: number; hedgeMs: number;
  jevAllowed: (tokens: number) => Promise<boolean>;       // the sample inbox's daily Jev cap; true in account mode
  /** The sample inbox's daily cap on seconds of audio sent to speech to text, by address and in all (allowed when left out). */
  audioAllowed?: (secs: number) => Promise<boolean>;
  /** The sample inbox's daily caps on the writer's tokens, by address and in all, told after each request (allowed when left out). */
  claudeAllowed?: (tokens: number) => Promise<boolean>;
  /**
   * The most writer requests one session may start, hedges included (no bound when left out). Past it a sample session ends; one
   * on the wearer's own key asks to be renewed once nothing is going on, as at its two hours, and a fresh one carries on.
   */
  streamsMax?: number;
  /** Whether the sample inbox's day is already spent, by everyone or from this address; asked once, at a sample hello (never when left out). */
  sampleSpent?: () => Promise<boolean>;
  connect: Connect; sttKey: string; stt: Omit<SttOptions, 'key' | 'keyterms'>;
  /** A test seam: builds the inbox instead of the sample or Chesly one. `fetch` is the session's counted fetch. */
  makeInbox?: (hello: { mode: 'sample' | 'account'; cheslyKey?: string; arrived?: true; added?: Added[]; arrive?: Arrive }, counted: typeof fetch) => Inbox;
  /** Whether a question is caught while the wearer keeps talking (true when left out). */
  earlyCatch?: boolean;
  /**
   * With a speech model that reads whether the speaker has finished (scribe_v3_live), a question caught at the last word heard
   * waits until that reading of the words reaches this bar: its words can trail the voice, so a question can look complete while
   * the wearer is still saying it. Models that give no reading are not held (0.4 when left out).
   */
  turnBar?: number;
  /** Whether each judged line's scores go out as a `judged` event, for the bench (false when left out). */
  scores?: boolean;
  /** Whether the wearer's own "Send it." may start the send of the draft that waits (true when left out). */
  voiceSend?: boolean;
  /** Whether a new message on the lens comes with the reply he suggests, when the chat or the talk holds one (false when left out; the server's SUGGEST_ON_ARRIVAL, "1" by default). */
  suggestOnArrival?: boolean;
  /** A test seam: the writer's limits on each request, to its first event and between events (FIRST_EVENT_MS and EVENT_GAP_MS when left out). */
  writerLimits?: { firstEventMs: number; eventGapMs: number };
  /** live-answers: the wearer's rough place, from the connection the session opened on; the weather there is fetched for it. In memory only. */
  place?: Place | null;
  /**
   * While a voice is taught: whether another voice's line that sounds like the wearer's clip, and that would be something only he may
   * cause, makes the lens ask "Was that you?" (true when left out; the server's VOICE_RESCUE, "1" by default).
   */
  voiceRescue?: boolean;
  /**
   * The wearer's memory, by his secret id: the hello's `me`, or on an account a hash of his key. Left out, or with no id, nothing is
   * noted or recalled, and every prompt and event is as it is with no notes.
   */
  memory?: (id: string) => Memory;
  /** Fidget's embedder: a line's print, to tell whose voice it is. Left out, or when it does not answer, every line is someone's. */
  embed?: Embed;
  /** Wakes the embedder in the background as a session starts that knows voices, so its first line pays no cold start. */
  wakeEmbedder?: () => void;
  /** Keeps the object alive for work that outlives the socket: the last pass of notes when a session closes. */
  keepAlive?: (work: Promise<unknown>) => void;
  /**
   * A server that keeps its usage: told each answer of Jev's with its tokens, and each request sent to the writer, once it is over,
   * with its speed and its tokens, in either mode. Left out, nothing is told and nothing more is counted.
   */
  usage?: UsageSink;
  /** Whether every writer request goes at standard speed (false when left out; the server's WRITER_SPEED, "standard"). */
  standardSpeed?: boolean;
}

export const DRAFT_LIFE_MS = 60_000;
// After a send by voice, the lens's window (2 s) and a little more: the same draft is not sent by voice again meanwhile. Once it
// is over and no `send` came, the window was stopped and the draft waits again.
export const SENDIT_HOLD_MS = 3_000;
export const LENS_LIFE_MS = 30_000;
// A draft put away comes back only with this long or more of its time on the lens left, to be read and tapped; with less, the lens
// says once that it was not sent, in its place.
export const BACK_MIN_MS = 3_000;
// What the server leaves of a waiting draft's time on the lens for an event to land there: a newer message or who wrote goes on the
// draft only while the lens will still show it by then.
const LAND_MS = 1_000;
const POLL_MS = 500;
const POLL_FOR_MS = 5_000;
const HOLD_TAIL_MS = 5_000;         // a committed line this soon after a hold ends still counts as held
// His name, a pause, then the line. Speech to text ends a line where the speaker pauses, and people pause after a name, so "Fidget,
// ... how far away is the moon?" comes as his name alone and then a question. His name alone wakes him only once the wearer has
// been quiet this long after it:
export const NAME_ALONE_WAIT_MS = 700;
// While the wearer's own sound goes on after his name, the wake waits for their line instead: until they have been quiet this long
// (speech to text hands a line over about a second after its last word), and never longer than NAME_WAKE_MAX_MS after his name.
export const NAME_QUIET_MS = 1_500;
export const NAME_WAKE_MAX_MS = 4_000;
// The wearer's next line that ends this soon after his name alone is one line with it, said to him by name, woken or not.
export const NAME_NEXT_MS = 8_000;
const VOICED_POWER = 500 * 500;     // a frame of the wearer's sound at least this loud (mean square, of 32 768²) is speech
const VOICED_RECENT_MS = 250;       // sound this fresh when his name's line ends is the wearer already going on: under the pause that ended the line
const CHATS_SHOWN = 8;              // the recent direct chats the phone page can pick from
const GIST_OVER = 90;               // a new message longer than this, in characters, gets a gist
const GIST_READ_MAX = 2_000;        // the most of one message the gist is written from
const LENS_SLACK_MS = 1_000;        // a card's time on the lens runs from when the glasses show it whole, a little after its event
const CUTS_MAX = 3;                 // questions caught early in one stretch of speech, at most
// Another voice gets no early catch and no check that a line carries on, so a pause inside its question must not end it.
const OTHER_SILENCE_SECS = 0.7;
const OPEN_MAX = 50;                 // the open promises held, as the phone keeps them
// A whisper cannot show over a new message or his own card: when that card leaves within this long, the whisper waits for it.
const COVER_WAIT_MS = 6_000;
export const AUDIO_REPORT_SECS = 60;  // the sample inbox's audio is told to the meter in pieces this long
const AUDIO_REPORT_BYTES = AUDIO_REPORT_SECS * 32_000;   // 16 kHz, 16-bit mono
// However quiet, a session asks for a new one after this long, as it does when its calls run out.
export const SESSION_LIFE_MS = 2 * 3_600_000;
// A tap's `now` or a `nudge` goes to work at most once in this long: a person taps a few seconds apart at most.
export const PRESS_GAP_MS = 2_000;
// A send, a drop, a change or a stop by voice waits this long after its line ended, at most, for the check of whose voice it is in.
export const DOUBT_WAIT_MS = 2_500;
// "Was that you?", once the lens shows it, waits this long for the wearer's tap; then it is a no. The lens answers no a little sooner.
export const WHOSE_MS = 8_000;
// Until then the lens holds it unseen: a tap on the dark lens within 15 s brings it up. The server waits a second more.
export const WHOSE_HELD_MS = 16_000;
// Notes are written after a pause in the talk this long, about this often while the talk goes on, and when the session closes.
export const NOTE_PAUSE_MS = 20_000;
export const NOTE_EVERY_MS = 60_000;
const NOTE_LINES_MAX = 60;           // lines held for the next pass; past it the oldest go
export const PASSES_MAX = 400;       // passes one session may ask for
// The search for notes that bear on a line starts as it ends, beside its judge, and gives up after RECALL_MAX_MS. A writer that asks
// for the notes waits for them RECALL_WAIT_MS at most from when it asks; later, it writes with none. The wait is only ever spent on
// a search that is still out: a message that needs a note and is written without it asks the wearer for words he already gave.
export const RECALL_MAX_MS = 2_000;
export const RECALL_WAIT_MS = 900;
// A question about one person whose messages hold no answer is also given the newest notes about them, this many at most.
export const BRIEF_MAX = 6;
// While he knows voices: a pass waits this long at most for the voices of its lines to be told; a voice not told by then is someone.
export const PRINT_WAIT_MS = 15_000;
export const PRINT_LINES_MAX = 300;   // lines in another voice one session may match, at most

type DraftEvent = Extract<ServerEvent, { t: 'draft' }>;
/** Whose voice a held line turned out to be, for learning, naming and the note pass only: see Session.voiced. */
type Told = NonNullable<Heard['voice']> | 'wearer' | undefined;
/**
 * The draft that waits: its minute runs from `at`. shown: the draft event the lens was given for it, as it was last shown; read: when
 * the newest message of the chat its writer read was written, null when it read none; turn: the line that wrote it, for `other`;
 * answers: the message of theirs it answers.
 */
interface Waiting {
  id: string; person: InboxPerson; text: string; at: number; timer: unknown; shown: DraftEvent | null; read: string | null; turn: Turn | null;
  answers: Bubble | null;
}
/** Whom else the line of a draft has its words go to, by the draft's id. heir: the line that took the lens from that draft. */
interface Also { id: string; who: Promise<InboxPerson[]>; heir?: Turn }
/**
 * A draft put away: by: the line it is put away for; null once that line is over, and it waits for what stands in front of it to go.
 * also: whom else its words go to, offered after its send once it is back.
 */
type Away = Waiting & { by: Turn | null; also: Also | null };
/** Words offered after a send: for whom, once the judge has read it (the people found for one name, the likeliest first). */
interface Offering { people: InboxPerson[] | null; text: string; at: number }
/** One voice's stretch of speech: the line still coming in, and the questions caught early in it. */
interface Stretch { pending: Turn | null; cut: { taken: string[]; question: string; turn: Turn } | null; cuts: number }
interface Arriving extends Arrival { gist?: string | null }   // gist: written, or null; left out until it is
/** The reply he suggests for the new message on the lens: its turn while it is written (began: its first event is out), then its draft. */
interface Suggesting { turn: Turn; person: InboxPerson; text: string; message: InboxMessage; began: boolean; id: string | null }
/** The check of whose voice a line of the wearer's is in, started when the line ended (at): whether it sounds like him, or null. */
interface Check { sounds: Promise<Sounds | null>; at: number; heard: string }
/**
 * "Was that you?", open: by its id, for the line it is about (null for a draft already written), the draft it is about, if any, and
 * what the line would do. held: the lens has not shown it yet; it keeps nothing waiting until it does (shown). answer: the wearer's
 * tap (yes), or a swipe, its time or anything that takes it off the lens (no).
 */
interface Question { id: string; turn: Turn | null; draft: string | null; does: Does; held: boolean; shown: () => void; answer: (yes: boolean) => void }
type Said = { talk: TalkLine[]; lastSelf: number | null; all: TalkLine[] };

/** The bytes a base64 string holds. */
function bytesOf(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/** Whether a frame of sound (16-bit samples) is loud enough to be speech: its mean square, from every fourth sample. */
function voiced(pcm: Uint8Array): boolean {
  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let sum = 0;
  let n = 0;
  for (let i = 0; i + 1 < view.byteLength; i += 8) {
    const v = view.getInt16(i, true);
    sum += v * v;
    n += 1;
  }
  return n > 0 && sum / n >= VOICED_POWER;
}

/** His name and what the wearer went on with after it, as one line: "Fidget." and "How far away is the moon?". */
function joinName(name: string, rest: string): string {
  const head = name.replace(/[\s,;:-]+$/u, '');
  return `${/[.!?…]$/u.test(head) ? head : `${head}.`} ${rest.trim()}`;
}

/**
 * Whether a line was a request to him, as the judge and the writers read it: it wrote, changed, sent or dropped a message, stopped
 * the listening, brought up a message to answer, or was answered from the wearer's messages or his notes. What it asked is in a
 * draft or an answer already, and is no note. Talk, a promise and a question about the world go to the next pass.
 */
function asked(turn: Turn, end: TurnEnd): boolean {
  if (end.kind === 'answer') return turn.answered !== null && turn.answered.topic !== 'world';
  return end.kind !== 'nothing' && end.kind !== 'pledge';
}

function settled(d: Delivery): boolean {
  return d.status === 'sent' || d.status === 'delivered';
}

export class Session {
  private inbox: Inbox | null = null;
  private turnDeps: Omit<TurnDeps, 'emit'> | null = null;
  private opening = false;
  private mode: 'sample' | 'account' = 'sample';
  private listen: 'always' | 'hold' = 'always';
  private voices: 'all' | 'mine' = 'all';          // whose voices Fidget may hear
  private holding = false;
  private offRecord = false;
  private stopped = false;             // the sample inbox's daily cap was reached
  private closed = false;
  private renewed = false;
  private calls = 0;
  private aged = false;                // the session has had its time: it lived SESSION_LIFE_MS, or on the wearer's own key it started more writer requests than streamsMax
  private audioBytes = 0;              // the sample inbox's audio not yet told to the meter
  private refusedAt: number | null = null;   // when a provider last refused the key or the balance: the session rests REST_MS from then
  private lastOut: ServerEvent | null = null;

  private readonly running = new Set<Turn>();   // lines that have ended, being judged or worked on
  private last: Turn | null = null;             // the last turn that took over, for `other`
  private readonly dead = new WeakSet<Turn>();
  private readonly tookOver = new WeakSet<Turn>();
  private draft: Waiting | null = null;
  // Whom else the line of a draft has its words go to, by the draft's id; after its send, those words, offered to them as a new draft.
  // heir: the line that took the lens from that draft; when it changes the draft, its own draft keeps them.
  private also: Also | null = null;
  // The words offered after a send, from the send on. A line that takes the lens, or going off the record, lets them go.
  private offering: Offering | null = null;
  private offered: { id: string; people: InboxPerson[] } | null = null;   // the offered draft, while it waits: a swipe up goes to the next
  // The drafts put away, the newest last: each waited on the lens when a line of the wearer's took it over, and is put away for that
  // line (`by`; null once that line is over). The newest comes back as it was, at once when the line changed nothing of it, or once
  // what stands in front of it (the line's card, or a new message's draft and its send or drop) has gone and had its time on the
  // lens; the older ones wait behind it, each for the one in front. A change of it, or the same words to someone else, takes its
  // place; a scratch lets it go, and so does a line that takes it back while being one more message; going off the record lets them
  // all go.
  private away: Away[] = [];
  private backTimer: unknown = null;                     // the newest put away comes back once the card that took its place has had its time
  private readonly shownDraft = new WeakMap<Turn, DraftEvent>();   // the last draft each line showed, as it went out
  private sending = 0;
  private sentByVoice: { id: string; at: number } | null = null;   // the last `sendit`, for SENDIT_HOLD_MS
  // The draft a line was judged for sending, and how many newer messages of theirs it showed then.
  private readonly sendsDraft = new WeakMap<Turn, { id: string; newer: number }>();
  // The draft that waited when each line began, by its id (null for none): a reply he suggests that came after the line's first
  // words was not on the lens when he began it.
  private readonly begunOver = new WeakMap<Turn, string | null>();
  // The draft that waited when each line was judged, by its id (null for none): the draft its change, its redirect or its scratch is of.
  private readonly readOver = new WeakMap<Turn, string | null>();
  // Their messages that stood above the draft a line put away when it took over (newer), by that line, for the draft of the same
  // chat the line may write in its place.
  private readonly replaced = new WeakMap<Turn, { chat: string; newer: Bubble[] }>();
  private lastDraft: DraftEvent | null = null;                     // the last draft event that went out
  private lens: { person: InboxPerson; at: number } | null = null;
  // What is on the lens, besides a draft: until its own time is up (a whisper's, or an answer's or a message's time to read).
  private shown: { kind: 'answer' | 'whisper' | 'incoming'; at: number; ms: number; texts: string[] } | null = null;
  private came: { person: InboxPerson; text: string; message?: InboxMessage } | null = null;   // the last new message brought to the lens
  private readonly timers = new Set<unknown>();
  private readonly stretches: Record<Voice, Stretch> = { self: { pending: null, cut: null, cuts: 0 }, other: { pending: null, cut: null, cuts: 0 } };

  // the talk he follows: in memory only, never logged
  readonly talk: Talk;
  private readonly talkBefore = new WeakMap<Turn, { talk: TalkLine[]; lastSelf: number | null; all?: TalkLine[] }>();   // the talk as it was when a line ended, until it is judged
  private readonly heardBy = new WeakMap<Turn, string>();   // the heard words of a line in the wearer's voice, by its turn
  private drafted: string | null = null;                     // the heard words that wrote the draft that waits, if it was heard
  private before: (Before & { who: Voice; at: number }) | null = null;   // the last answer that went out, for 15 seconds, for a line that follows on from it
  private beforeTimer: unknown = null;

  // whispers
  private hushedUntil = 0;
  private readonly whisperAt: Record<Voice, number | null> = { self: null, other: null };   // when the last whisper in each voice started
  private gapLine: { turn: Turn; wake: () => void } | null = null;   // the newest line to be whispered, waiting for the 3 seconds since the last to pass

  // promises: the open ones the phone keeps, and those kept since it last said; in memory only, never logged
  private open: Pledge[] = [];

  // new messages that come to the lens
  private picked: string[] | 'all' = [];
  private readonly life = new AbortController();     // the watch of the inbox, and a gist being written, end with it
  private readonly arrivals = new Map<string, Arriving>();   // the newest new message of each chat, waiting its turn
  private arriving = false;                          // a new message is being made ready for the lens
  private restUntil = 0;                             // the card that ended the last thing stands until then: no new message before
  private restTimer: unknown = null;
  private suggests = true;                           // the hello did not say suggest: false (the tour)
  private suggestion: Suggesting | null = null;      // the reply he suggests for the new message on the lens

  // live-answers: the rough place and its weather, in memory only, for this session; never stored, logged or carried over
  private live: Live | null = null;

  // speech to text: one stream per voice
  private voice: Voice = 'self';                     // whose voice the audio frames that come are in
  private readonly ears: Record<Voice, Ear>;
  private holdTail: unknown = null;                  // the hold just ended; its committed line is still coming
  private nameAlone: { text: string; at: number; woke: boolean; timer: unknown | null } | null = null;   // his name heard alone: what the wearer says next is one line with it
  private voicedAt = -Infinity;                      // when the wearer's own sound was last loud enough to be speech
  private holdFinal = false;                         // a whole line was heard during the current hold
  private reading: Reading | null = null;            // the wearer reads the ready text: every frame is the reading's alone

  // The check of whose voice a line is in, while the wearer has taught his voice: his clip and the last seconds of sound, in memory
  // only, never logged. It only ever adds a question: a line it doubts asks "Was that you?", and only his tap answers yes.
  private readonly voiceCheck: VoiceCheck;
  private readonly checks = new WeakMap<Turn, Check>();
  private readonly answered = new WeakMap<Turn, boolean>();   // the wearer's answer for a line, the rest of its turn
  private readonly doubtLater = new WeakMap<Turn, string>();  // a message whose voice was doubted before its draft went out: its line
  private readonly doubted = new Set<string>();               // drafts whose question is open: neither a tap nor his voice sends them
  private question: Question | null = null;

  // The wearer's memory: his notes, by his secret id. The lines heard since the last pass are in memory only, never logged.
  private memory: Memory | null = null;
  private wearer: string | null = null;              // what the wearer is called
  private remembering = false;                       // notes are written
  private noteCount = 0;                             // notes kept, so a line is searched only when there are some
  private toNote: Heard[] = [];
  private noteTimer: unknown = null;
  private passes = 0;
  private passing = false;
  private readonly recalls = new WeakMap<Turn, Promise<Note[]>>();

  // The voices he knows, from the wearer's memory, while he has turned them on: each kept voice's clip in memory only, never logged.
  // Each line in another voice is matched against them in the background, and its notes say whose it was.
  private prints: Prints | null = null;
  // The voice each held line is being matched to: a voice of the memory's (for a line counted as his, a voice that is clearly not his),
  // 'wearer' (a line counted as another voice's that is his), or undefined (as it was counted).
  private readonly voiced = new Map<Heard, Promise<Told>>();
  private printLines = 0;
  private readonly present = new Set<string>();         // the voices heard in this conversation, which a line may join
  private readonly folded = new Map<string, string>();  // a voice taken into another in this conversation: its id, the other's
  // Lines in another voice are embedded as they end, all at once, but told and applied one at a time, in the order they ended: each
  // against the voices as the lines before it left them. What they change is written to the memory in the same order.
  private settling: Promise<unknown> = Promise.resolve();
  private voiceWrites: Promise<unknown> = Promise.resolve();
  private readonly pledged = new WeakMap<Turn, Pledge>();   // the promise a line in another voice kept, for its voice's name once known
  private skew = 0;                                  // the sample inbox, for scripts: how far the session's clock has been moved on
  private readonly deps: SessionDeps;

  constructor(deps: SessionDeps) {
    this.deps = { ...deps, now: () => new Date(deps.now().getTime() + this.skew) };
    this.ears = { self: this.ear('self'), other: this.ear('other') };
    this.voiceCheck = new VoiceCheck({
      fetch: this.countedFetch(), key: deps.sttKey, now: () => this.deps.now().getTime(),
      set: (fn, ms) => this.timer(fn, ms), clear: (h) => this.untimer(h), refused: () => this.refused(),
    });
    this.talk = new Talk({ now: () => this.deps.now().getTime(), set: (fn, ms) => this.timer(fn, ms), clear: (h) => this.untimer(h) });
  }

  async onText(raw: string): Promise<void> {
    if (this.closed) return;
    const m = parseClientMessage(raw);
    if (!m) return;
    // The app's ping is answered at once, before the hello is handled too: the link is alive.
    if (m.t === 'ping') return this.emit({ t: 'pong' });
    if (m.t === 'hello') return this.hello(m);
    // The phone streams audio as soon as its hello is out: whose voice it is in counts while the hello is still handled.
    if (m.t === 'voice') {
      this.voice = m.who;
      return;
    }
    // The wearer's clip comes as the session starts, beside the hello, and goes when he forgets his voice.
    if (m.t === 'clip') {
      this.voiceCheck.teach(m.pcm === undefined ? null : bytesOf(m.pcm));
      this.learnWearer(m.pcm === undefined);
      return;
    }
    if (!this.inbox || this.stopped) return;
    switch (m.t) {
      case 'say': {
        const who = m.who ?? 'self';
        if (m.heard && (this.offRecord || !this.hears(who))) return;
        return this.line(m.text, !m.heard, null, who, m.heard === true);
      }
      case 'hush':
        // Its own end when it says one: the app tells a session after a ready what is left of the wearer's hush.
        this.hushedUntil = this.deps.now().getTime() + (m.forMs ?? HUSH_MS);
        this.stopWhispers(null);
        return;
      case 'hold':
        return this.hold(m.on);
      case 'send':
        return this.send(m.draft);
      case 'drop':
        // A draft put away for the line whose card was closed comes back: the wearer closed that card, not the draft. A draft put
        // away behind the one he dropped comes back too: he dropped the one in front of it.
        this.question?.answer(false);
        this.cancelAll();
        this.forgetDraft();
        this.shown = null;
        this.emit({ t: 'dismiss', why: 'dropped' });
        this.calm();
        return;
      case 'other':
        return this.other();
      case 'record':
        // Going off the record from the menu stops what is being worked on, as the spoken command does, and a draft put away for it
        // goes; said again, it stops nothing.
        if (m.off && !this.offRecord) {
          this.cancelAll();
          this.forgetAway();
        }
        this.setOffRecord(m.off);
        return;
      case 'listen':
        this.listen = m.mode;
        this.deafen();
        this.ready();
        return;
      case 'voices':
        this.voices = m.mode;
        this.deafen();
        this.ready();
        return;
      case 'now':
        return this.now();
      case 'keep': {
        // The card is up for longer: whoever it is about stays on the lens for a spoken answer, and the card for its time to read,
        // which a new message that waits waits for too (the rest timer, set for the old end, sets itself again then).
        const now = this.deps.now().getTime();
        if (this.lens) this.lens.at = now;
        if (this.shown) {
          this.shown = { ...this.shown, at: now, ms: readMs(this.shown.texts) + LENS_SLACK_MS };
          this.restUntil = Math.max(this.restUntil, now + this.shown.ms);
        }
        return;
      }
      case 'closed':
        // Her message left the lens: what the wearer says next is no answer to her. The reply he suggests for it goes with it,
        // still being written or waiting.
        if (this.shown?.kind === 'incoming') this.shown = null;
        this.came = null;
        this.dropSuggestion(true);
        this.calm();
        return;
      case 'unseen':
        // The reply he suggested came when the lens no longer showed her message, so it was never shown: it goes, and only it.
        // What is on the lens and who it is about stay.
        if (this.suggestion !== null && this.suggestion.id === m.draft) {
          this.dropSuggestion(true);
          this.calm();
        }
        return;
      case 'pledges':
        this.open = m.open;
        return;
      case 'nudge':
        return this.nudge(m.id);
      case 'mine':
        if (this.question?.id === m.id) this.question.answer(m.yes);
        return;
      case 'asked':
        if (this.question?.id === m.id) this.question.shown();
        return;
      case 'forget':
        this.noteCount = m.id === undefined ? 0 : Math.max(0, this.noteCount - 1);
        void this.memory?.forget(m.id).catch(() => {});
        return;
      case 'read':
        // A reading has a speech to text of its own; another on, or the end, closes the one before.
        this.reading?.close();
        this.reading = m.on ? new Reading((heard) => this.ear('self', heard), (words) => this.emit({ t: 'read', words })) : null;
        return;
      case 'remember':
        this.remembering = m.on && this.memory !== null;
        if (!m.on) this.dropNotes();
        void this.memory?.remember(m.on).catch(() => {});
        return;
      case 'name':
        this.wearer = m.name === '' ? null : m.name;
        void this.memory?.rename(m.name).catch(() => {});
        return;
      case 'prints':
        return this.printsOn(m.on);
      case 'unprint':
        return this.unprint(m.id);
      case 'whois':
        return this.whois(m.id, m.name);
      case 'clock':
        // Scripts only, on the sample inbox: the lines held are noted at the time they were said, then the clock moves on.
        if (this.mode !== 'sample') return;
        this.pass();
        this.skew += m.ms;
        return;
      case 'people':
        this.picked = m.picked;
        for (const chat of [...this.arrivals.keys()]) if (!this.isPicked(chat)) this.arrivals.delete(chat);
        return this.chats();
    }
  }

  /** Audio from the glasses, in the voice the last `voice` named: that voice's first frame opens its speech to text, the rest stream into it. */
  onAudio(pcm: Uint8Array): void {
    if (this.closed || !this.turnDeps || this.stopped) return;
    // While he reads for his voice, the frames are the reading's alone, held or not, on the record or off: he asked for it.
    if (this.reading !== null) {
      this.reading.audio(pcm);
      if (this.mode === 'sample') this.heardAudio(pcm.length);
      return;
    }
    if (this.offRecord) return;
    const who = this.voice;
    if (!this.hears(who)) return;
    if (this.listen === 'hold' && !this.holding) return;
    if (who === 'self' && voiced(pcm)) {
      this.voicedAt = this.deps.now().getTime();
      this.wakeAfter(NAME_QUIET_MS);   // his name alone waits while the wearer goes on speaking after it
    }
    this.voiceCheck.heard(who, pcm);
    this.ears[who].audio(pcm);
    if (this.mode === 'sample') this.heardAudio(pcm.length);
  }

  /** Counts the sample inbox's audio, and tells the meter of each AUDIO_REPORT_SECS of it: past its cap, the session stops. */
  private heardAudio(bytes: number): void {
    const allowed = this.deps.audioAllowed;
    if (!allowed) return;
    this.audioBytes += bytes;
    while (this.audioBytes >= AUDIO_REPORT_BYTES) {
      this.audioBytes -= AUDIO_REPORT_BYTES;
      this.calls += 1;                                 // asking the meter is an outbound call too
      allowed(AUDIO_REPORT_SECS).then((ok) => { if (!ok) this.stop(); }, () => {});
    }
  }

  close(): void {
    if (this.closed) return;
    this.life.abort();
    this.live?.close();   // live-answers
    this.arrivals.clear();
    this.closeEars();
    this.reading?.close();
    this.reading = null;
    this.talk.clear();
    this.open = [];
    this.forgetBefore();
    this.cancelAll();
    this.forgetDraft();
    this.forgetAway();
    this.question?.answer(false);
    this.voiceCheck.teach(null);
    this.pass(true);
    for (const h of this.timers) this.deps.clearTimer(h);
    this.timers.clear();
    this.closed = true;
  }

  /** Speech to text calls this with the words so far, and with the whole line once it ends, in the voice they were heard in. */
  async heard(text: string, final: boolean, who: Voice = 'self', reading?: number): Promise<void> {
    if (this.closed || !this.inbox || this.stopped || this.offRecord || !this.hears(who)) return;
    const mine = who === 'self';
    const held = mine && (this.holding || this.holdTail !== null);
    if (final && mine) this.endHoldTail();
    if (final && mine && this.holding) this.holdFinal = true;
    // The sound of a whole line, while a voice is taught; the next line in this voice starts after it.
    const sound = final ? this.voiceCheck.cut(who) : null;
    const stretch = this.stretches[who];
    // His name alone waits for what the wearer says next, and that is one line with it (afterName). A held line is its own.
    if (held) this.forgetName();
    const whole = mine && !held ? this.afterName(text, final) : text;
    if (whole === null) {
      this.endStretch(who);
      if (stretch.pending) this.kill(stretch.pending);
      stretch.pending = null;
      return;
    }
    const said = this.uncut(whole, who);
    if (final) this.endStretch(who);
    if (said === null) {                               // only words a question caught early took
      if (final && stretch.pending) this.kill(stretch.pending);
      if (final) stretch.pending = null;
      this.calm();
      return;
    }
    if (!final) {
      if (!stretch.pending) {
        // A held line of the wearer's begins: it wins over a suggestion not begun. Any other line wins only when its turn takes
        // over, so talk that is not for Fidget leaves the suggestion be.
        if (held) this.dropSuggestion(false);
        stretch.pending = this.newTurn(held, said.after, who);
      }
      stretch.pending.partial(said.text, reading);
      return;
    }
    const turn = stretch.pending ?? this.newTurn(held, said.after, who);
    stretch.pending = null;
    return this.line(said.text, held, turn, who, true, held ? null : sound);
  }

  /**
   * His name said alone, in the wearer's voice, with no hold. Speech to text ends a line where the speaker pauses, and people pause
   * after a name: "Fidget, ... how far away is the moon?" came as his name alone, which woke him with who is waiting, and then a
   * question he left dark. So the wearer's next line that ends within NAME_NEXT_MS of his name alone is one line with it, as if no
   * pause had ended a line: said to him by name, it takes the lens over whatever his name had brought there. And his name alone
   * wakes him only once the wearer has been quiet for NAME_ALONE_WAIT_MS: while their own sound goes on, the wake waits for their
   * line (wakeAfter), so a question after his name is answered with no card of who is waiting before it. Null: this line is his
   * name, held back until it wakes him or is joined. A word or less after it is a fragment: it is dropped, and the name wakes him.
   */
  private afterName(text: string, final: boolean): string | null {
    const name = this.nameAlone;
    const now = this.deps.now().getTime();
    if (name === null || now - name.at > NAME_NEXT_MS) {
      this.forgetName();
      if (!final || !onlyName(text)) return text;
      this.nameAlone = { text: text.trim(), at: now, woke: false, timer: null };
      this.wakeAfter(now - this.voicedAt < VOICED_RECENT_MS ? NAME_QUIET_MS : NAME_ALONE_WAIT_MS);
      return null;
    }
    if (!final) {
      this.wakeAfter(NAME_QUIET_MS);   // words of a line are coming: the wearer went on
      return joinName(name.text, text);
    }
    if (text.trim().split(/\s+/).filter(Boolean).length < 2) {
      if (name.woke) {
        this.forgetName();
        return text;
      }
      this.wakeByName();
      return onlyName(text) ? null : text;   // his name said twice wakes him once
    }
    this.forgetName();
    return joinName(name.text, text);
  }

  /** The wake his name alone is waiting for, this long from now and never later than NAME_WAKE_MAX_MS after his name. */
  private wakeAfter(ms: number): void {
    const name = this.nameAlone;
    if (name === null || name.woke) return;
    if (name.timer !== null) this.untimer(name.timer);
    const left = name.at + NAME_WAKE_MAX_MS - this.deps.now().getTime();
    name.timer = this.timer(() => this.wakeByName(), Math.max(0, Math.min(ms, left)));
  }

  /**
   * The wearer did not go on after his name, or went on for too long to wait: the line is his name, and it wakes him. The name is
   * kept for the line that may still end after it.
   */
  private wakeByName(): void {
    const name = this.nameAlone;
    if (name === null || name.woke) return;
    if (name.timer !== null) this.untimer(name.timer);
    name.timer = null;
    name.woke = true;
    if (this.closed || !this.inbox || this.stopped || this.offRecord) return;
    this.line(name.text, false, null, 'self', true).catch(() => {});
  }

  /** His name alone is done with: it was joined to a line, a held line began, its time is over, or everything stops. */
  private forgetName(): void {
    const name = this.nameAlone;
    if (name === null) return;
    if (name.timer !== null) this.untimer(name.timer);
    this.nameAlone = null;
  }

  // ---- hello ----

  private async hello(m: Extract<ClientMessage, { t: 'hello' }>): Promise<void> {
    if (this.inbox || this.opening || this.stopped) return;
    if (m.mode === 'sample' && this.deps.sampleOff) {
      this.emit({ t: 'error', kind: 'off' });
      return;
    }
    this.opening = true;
    try {
      // A day already spent says so at once, before anything is read or heard; a meter that cannot say lets the session open.
      if (m.mode === 'sample' && this.deps.sampleSpent) {
        this.calls += 1;                               // asking the meter is an outbound call too
        if (await this.deps.sampleSpent().catch(() => false)) {
          this.emit({ t: 'error', kind: 'off' });
          return;
        }
      }
      const fetch = this.countedFetch();
      // live-answers: the weather for the rough place is fetched beside the inbox's names, and every 30 minutes after.
      const live = this.live ??= new Live({ place: this.deps.place ?? null, fetch, now: this.deps.now, set: (fn, ms) => this.timer(fn, ms), clear: (h) => this.untimer(h), signal: this.life.signal });
      live.start();
      // What the session before handed over at its renewal: context only, read as data that is not trusted.
      const carried = m.carry === undefined ? null : readCarry(m.carry, this.deps.now().getTime());
      const kept = m.mode === 'sample' ? carried?.sample ?? null : null;
      const arrived = m.arrived === true || kept?.arrived === true;   // a new socket of the same lens: the sample's first new message has come already
      const added = kept && kept.added.length > 0 ? kept.added : undefined;
      const arrive = m.mode === 'sample' ? m.arrive : undefined;   // one more new message, for scripts and the bench: the sample inbox only
      const inbox = this.deps.makeInbox
        ? this.deps.makeInbox({ mode: m.mode, ...(m.cheslyKey ? { cheslyKey: m.cheslyKey } : {}), ...(arrived ? { arrived } : {}), ...(added ? { added } : {}), ...(arrive ? { arrive } : {}) }, fetch)
        : m.mode === 'sample' ? createSampleInbox(this.deps.now, { arrived, zone: m.zone, ...(added ? { added } : {}), ...(arrive ? { arrive } : {}), ...(kept?.made ? { made: kept.made } : {}) }) : createCheslyInbox({ key: m.cheslyKey ?? '', fetch });
      const names = await inbox.names();
      if (this.closed) return;
      const sample = m.mode === 'sample';
      // Jev's tokens go to the sample inbox's daily cap, and each answer to a server that keeps its usage, in either mode.
      const keeps = this.deps.usage !== undefined;
      const onTokens = (t: number): void => {
        if (sample) this.tokens(t);
        this.used((usage) => usage.jev(t));
      };
      const jev = createJev({ key: this.deps.jevKey, fetch: this.judgeFetch(fetch), ...(sample || keeps ? { onTokens } : {}) });
      const writer = createWriter({
        client: this.countedAnthropic(), zone: m.zone, hedgeMs: this.deps.hedgeMs,
        after: (ms, fn) => { const h = this.timer(fn, ms); return () => this.untimer(h); },
        ...(this.deps.writerLimits ? { limits: this.deps.writerLimits } : {}),
        ...(this.deps.standardSpeed ? { standardSpeed: true } : {}),
      });
      this.turnDeps = {
        inbox, jev, writer, now: this.deps.now, zone: m.zone, names, newId: this.deps.newId, pledges: () => this.open,
        after: (ms, fn) => { const h = this.timer(fn, ms); return () => this.untimer(h); },
        live: (wait) => live.now(m.zone, wait === false ? 0 : undefined),   // live-answers
      };
      this.inbox = inbox;
      this.mode = m.mode;
      this.listen = m.listen;
      this.picked = m.picked ?? 'all';   // everyone's new messages reach the lens until the wearer picks
      this.voices = m.voices ?? 'all';
      this.suggests = m.suggest !== false;
      if (carried) this.takeUp(carried);
      this.timer(() => {
        this.aged = true;
        this.calm();
      }, SESSION_LIFE_MS);
      this.ready();
      void this.recollect(m);
    } catch (err) {
      this.emit({ t: 'error', kind: err instanceof InboxError ? cheslyKind(err) : 'chesly_down' });
      return;
    } finally {
      this.opening = false;
    }
    this.watch(this.inbox);
    await this.chats();
  }

  /**
   * Takes up, silently, what the session before handed over: the talk, the answer before while it lasts, who and what is on
   * the lens. Nothing here is judged, written or sent: it only stands around the next line the wearer's conversation brings.
   * Another voice's lines go at once when this session may not hear it.
   */
  private takeUp(h: Handover): void {
    this.talk.restore(h.talk);
    if (h.before) this.keepBefore(h.before);
    this.lens = h.lens;
    this.shown = h.shown;
    this.came = h.came;
    this.deafen();
  }

  /** What the next session needs to follow on, for the renew; null when there is nothing. Off the record, no talk. */
  private handover(): string | null {
    return writeCarry({
      talk: this.offRecord ? [] : this.talk.all(),
      before: this.offRecord ? null : this.before,
      lens: this.lens,
      shown: this.shown,
      came: this.came,
      sample: this.inbox?.handover?.() ?? null,
    }, this.deps.now().getTime());
  }

  private ready(): void {
    this.emit({ t: 'ready', v: PROTOCOL_VERSION, mode: this.mode, listen: this.listen, voices: this.voices });
  }

  // ---- lines ----

  /** Whether Fidget may hear this voice: the wearer's always, another only for the whole conversation while always listening. */
  private hears(who: Voice): boolean {
    return who === 'self' || (this.voices === 'all' && this.listen === 'always');
  }

  /** Stops hearing another voice when it may no longer be heard: its stream closes, its lines leave the talk, and its turns and its answer before go. */
  private deafen(): void {
    if (this.hears('other')) return;
    this.ears.other.close();
    const pending = this.stretches.other.pending;
    if (pending) this.kill(pending);
    this.stretches.other.pending = null;
    this.talk.drop('other');
    for (const t of this.running) {
      if (t.voice !== 'other') continue;
      this.kill(t);
      this.running.delete(t);
    }
    if (this.before?.who === 'other') this.forgetBefore();
  }

  /** What the session knows around a line, when it is judged, and which draft waits as it is. The line's own turn is not in its way. */
  private around(turn: Turn): Around {
    this.readOver.set(turn, this.draft?.id ?? null);
    const now = this.deps.now().getTime();
    const said = this.talkBefore.get(turn);
    const lastSelf = said?.lastSelf ?? null;
    const before = this.before;
    return {
      talk: (said?.talk ?? []).filter((l) => this.hears(l.who)), shows: this.shows(), spokeAgoMs: lastSelf === null ? null : now - lastSelf,
      talk90: (said?.all ?? said?.talk ?? []).filter((l) => this.hears(l.who)),
      hushed: now < this.hushedUntil, busy: this.inTheWay(turn), pledgeBusy: this.inTheWay(turn, true),
      before: before && { question: before.question, answer: before.answer, quiet: before.quiet, topic: before.topic, person: before.person, ...(before.tell ? { tell: true } : {}) },
      incoming: this.shows() === 'incoming' ? this.came : null,
      draft: this.draft && { person: this.draft.person, text: this.draft.text, ...(this.draft.shown?.newer ? { newer: this.draft.shown.newer } : {}) },
      arrival: this.arrivalWaits(),
      ...this.followable(turn),
    };
  }

  /** The new message the draft that waits is his suggestion for, while it waits: the wearer's own answer to it replaces it. */
  private arrivalWaits(): { person: InboxPerson; text: string; message: InboxMessage } | null {
    const s = this.suggestion;
    return s && s.id !== null && this.draft?.id === s.id ? { person: s.person, text: s.text, message: s.message } : null;
  }

  /**
   * Whether the draft that waits may be sent or dropped by voice for this line: the draft is written whole and nothing is writing
   * or rewriting a message, no send is out, it was not just sent by voice, and a reply he suggests already waited when the line
   * began. true: sent or dropped; false: only dropped, since sending by voice is off; undefined: neither. Remembers which draft it was.
   */
  private sendable(turn: Turn): boolean | undefined {
    const d = this.draft;
    const now = this.deps.now().getTime();
    const held = this.sentByVoice !== null && this.sentByVoice.id === d?.id && now - this.sentByVoice.at < SENDIT_HOLD_MS;
    const writing = [...this.running].some((t) => t !== turn && t.writing && !this.dead.has(t));
    // Nobody asked for his reply, and it came after the line's first words: words said before it was on the lens were not about it.
    const cameAfter = d !== null && this.suggestion?.id === d.id && this.begunOver.get(turn) !== d.id;
    if (!d || this.sending > 0 || this.offRecord || held || writing || cameAfter) return undefined;
    this.sendsDraft.set(turn, { id: d.id, newer: d.shown?.newer?.length ?? 0 });
    return this.deps.voiceSend !== false;
  }

  private followable(turn: Turn): Pick<Around, 'sendable'> {
    const sendable = this.sendable(turn);
    return sendable === undefined ? {} : { sendable };
  }

  /**
   * A line of the wearer's being worked on, a draft that waits or a send that is out: a whisper is never in the way of these. For a
   * promise (pledge), which is kept with no card, his own suggestion for a new message, being written or waiting, is not in the way.
   */
  private inTheWay(but: Turn | null = null, pledge = false): boolean {
    const unasked = pledge ? this.suggestion : null;
    const working = (t: Turn | null) => t !== null && t !== but && t !== unasked?.turn && !t.quiet && this.tookOver.has(t);
    return [...this.running].some(working) || Object.values(this.stretches).some((x) => working(x.pending))
      || (this.draft !== null && !(unasked !== null && this.arrivalWaits() !== null)) || this.sending > 0 || this.asking();
  }

  /**
   * Since the last whisper that counts for a line in this voice started: for the wearer's, only his own, so a whisper
   * another voice opened (the television's, one that ended in Skip.) never keeps his question dark; for another voice, any.
   */
  private whisperAgo(who: Voice, now: number): number | null {
    const counted = who === 'self' ? [this.whisperAt.self] : [this.whisperAt.self, this.whisperAt.other];
    const at = counted.filter((t): t is number => t !== null);
    return at.length === 0 ? null : now - Math.max(...at);
  }

  /**
   * Whether a whisper may start: not hushed, nothing in the way, and the lens dark or showing a whisper (the glasses ignore
   * one over anything else). At most one that counts for this voice starts in 3 seconds: the newest line inside them waits
   * for their end, and a line that waited is dropped when a newer one comes. Over a card that leaves within COVER_WAIT_MS
   * (a new message that came in a pause of the talk), the newest line waits for it to leave in the same way.
   */
  private async startWhisper(turn: Turn, who: Voice): Promise<boolean> {
    for (;;) {
      const ago = this.whisperAgo(who, this.deps.now().getTime());
      if (ago === null || ago >= WHISPER_GAP_MS) break;
      if (!(await this.waitNewest(turn, WHISPER_GAP_MS - ago))) return false;
    }
    const left = this.coveredFor();
    if (left > 0 && left <= COVER_WAIT_MS && !(await this.waitNewest(turn, left))) return false;
    const now = this.deps.now().getTime();
    if (now < this.hushedUntil || this.inTheWay() || this.coveredFor() > 0) return false;
    if (who === 'other' && this.wearerWhispering(null)) return false;
    this.whisperAt[who] = now;
    return true;
  }

  /** Waits this long as the newest line to be whispered: false when a newer one took its place, or it was stopped meanwhile. */
  private async waitNewest(turn: Turn, ms: number): Promise<boolean> {
    this.gapLine?.wake();                            // an older line waiting is dropped at once
    await new Promise<void>((resolve) => {
      const timer = this.timer(resolve, ms);
      this.gapLine = { turn, wake: () => { this.untimer(timer); resolve(); } };
    });
    if (this.gapLine?.turn !== turn || this.dead.has(turn) || this.closed) return false;
    this.gapLine = null;
    return true;
  }

  /** How long until the card that keeps a whisper off the lens leaves (a new message, or his own answer); 0 when there is none. */
  private coveredFor(): number {
    const shows = this.shows();
    const s = this.shown;
    if (!s || !(shows === 'incoming' || (shows === 'answer' && s.kind !== 'whisper'))) return 0;
    return s.at + s.ms - this.deps.now().getTime() + 1;
  }

  /** A whisper of the wearer's still being written, which another voice's never stops. */
  private wearerWhispering(but: Turn | null): boolean {
    return [...this.running].some((t) => t !== but && t.quiet && t.voice === 'self' && !this.dead.has(t));
  }

  private stopWhispers(but: Turn | null): void {
    for (const t of this.running) {
      if (t === but || !t.quiet) continue;
      this.kill(t);
      this.running.delete(t);
    }
  }

  /**
   * A turn takes over at its first event: the other turns stop and the waiting draft goes, before the event is out. rescued: another
   * voice's line that sounds like the wearer's clip, read as his: it does only what only he may cause, after his tap.
   */
  private newTurn(held: boolean, after: string | null = null, who: Voice = 'self', rescued?: string): Turn {
    const early = rescued === undefined && !held && who === 'self' && this.deps.earlyCatch !== false && this.stretches.self.cuts < CUTS_MAX;
    const turn: Turn = new Turn({
      ...this.turnDeps!,
      emit: (e) => {
        if (turn.keeps === 'quiet' || turn.keeps === 'silent') {
          // A promise overheard takes nothing over, and is dropped, as a whisper is, when something of the wearer's began while it
          // was written (his own suggestion for a new message is not that); never from a line still being worked on when the wearer
          // went off the record.
          const first = e.t === 'pledging' || (e.t === 'pledge' && turn.keeps === 'silent');
          if (this.offRecord || (first && this.inTheWay(null, true))) {
            this.kill(turn);
            return;
          }
        } else if (turn.quiet) {
          // A whisper takes nothing over, and is dropped when something of the wearer's began while it was written, and off the
          // record. At its first event it stops an older whisper still being written: a newer one that ends in Skip. leaves the older be.
          // Another voice's whisper is dropped too while one of the wearer's is still being written.
          if (this.offRecord) {
            this.kill(turn);
            return;
          }
          if (e.t === 'whisper' && (this.inTheWay() || (turn.voice === 'other' && this.wearerWhispering(turn)))) {
            this.kill(turn);
            return;
          }
          if (e.t === 'whisper') this.stopWhispers(turn);
        } else if (this.suggestion?.turn === turn) {
          // His suggestion for the new message stops nothing: the message is on the lens already, and the wearer's line wins over it.
          // One whose first event comes after her message's card has had its time goes with no word: the lens shows it no more.
          if (!this.suggestion.began && !this.cardUp()) {
            this.kill(turn);
            this.running.delete(turn);
            this.suggestion = null;
            this.calm();
            return;
          }
          this.suggestion.began = true;
          this.tookOver.add(turn);
        } else if (!this.tookOver.has(turn)) {
          this.takeOver(turn);
        }
        if (e.t === 'pledge') {
          this.kept(e.pledge, turn.keeps === 'silent' ? null : turn.keeps === 'quiet' ? 'whisper' : 'answer');
          this.pledged.set(turn, e.pledge);
        }
        if (e.t === 'draft') this.shownDraft.set(turn, e);
        this.emit(e);
        // A message whose voice was doubted before its draft went out: the lens asks over that draft.
        const doubted = this.doubtLater.get(turn);
        if (e.t === 'draft' && doubted !== undefined) {
          this.doubtLater.delete(turn);
          this.doubtDraft(e.id, doubted);
        }
      },
      // A score is no event of the turn's own: it takes nothing over.
      ...(this.deps.scores ? { judged: (scores) => this.emit({ t: 'judged', ...scores }) } : {}),
    }, {
      held, lens: this.lensPerson(), after, voice: who, around: () => this.around(turn), whisper: () => this.startWhisper(turn, who),
      taught: () => this.voiceCheck.taught,
      cut: early ? (words, question) => this.cutAt(turn, words, question) : null,
      turnBar: this.deps.turnBar ?? 0.4,
      // A held line is the wearer's by his finger, and another voice's line can cause nothing only he may; so only these are checked.
      ...(rescued !== undefined ? { rescue: true, mine: (does: Does) => this.askOnce(turn, does, rescued) }
        : !held && who === 'self' ? { mine: (does: Does) => this.mine(turn, does) } : {}),
      // Only a session that keeps notes hands a turn its notes: with none, nothing of a turn waits for them.
      ...(this.memory !== null ? { notes: () => this.notesFor(turn), brief: (name: string) => this.briefOf(name), wearer: () => this.wearer } : {}),
    });
    this.begunOver.set(turn, this.draft?.id ?? null);
    return turn;
  }

  /** A question caught while the wearer keeps talking: its words are a line of their own, and the words after them the next line. */
  private cutAt(turn: Turn, words: string[], question: string): void {
    const stretch = this.stretches.self;
    if (turn !== stretch.pending || this.closed) return;
    stretch.pending = null;
    stretch.cuts += 1;
    stretch.cut = { taken: [...(stretch.cut?.taken ?? []), ...words], question, turn };
    this.line(question, false, turn, 'self', true).catch(() => {});
  }

  /** The words heard, less those a question caught early in the same stretch took; null when nothing is left. */
  private uncut(text: string, who: Voice): { text: string; after: string | null } | null {
    const stretch = this.stretches[who];
    const cut = stretch.cut;
    if (!cut) return { text, after: null };
    const rest = restAfter(text, cut.taken);
    if (rest !== null && !cut.turn.declined) return rest === '' ? null : { text: rest, after: cut.question };
    // Speech to text changed the words the question took, or they were no question: the stretch is one line again.
    if (cut.turn.declined) stretch.cuts = CUTS_MAX;
    else this.kill(cut.turn);
    stretch.cut = null;
    if (stretch.pending) this.kill(stretch.pending);
    stretch.pending = null;
    return { text, after: null };
  }

  private endStretch(who: Voice): void {
    this.stretches[who].cut = null;
    this.stretches[who].cuts = 0;
  }

  private takeOver(turn: Turn): void {
    this.tookOver.add(turn);
    const d = this.draft;
    const newer = d?.shown?.newer ?? [];
    if (d !== null && newer.length > 0) this.replaced.set(turn, { chat: d.person.chat, newer });
    this.offering = null;   // a line that takes the lens wins over the words offered after a send
    for (const stretch of Object.values(this.stretches)) {
      if (stretch.pending && stretch.pending !== turn) {
        this.kill(stretch.pending);
        stretch.pending = null;
      }
    }
    for (const t of this.running) {
      if (t === turn) continue;
      this.kill(t);
      this.running.delete(t);
    }
    if (this.also !== null && this.also.id === this.draft?.id) this.also = { ...this.also, heir: turn };
    this.putAway(turn);
    this.last = turn;
  }

  /**
   * A line that has ended. It changes nothing until its turn takes over, so a line not for Fidget leaves everything be.
   * A heard line, in either voice, joins the talk he follows; a typed one does not.
   */
  private async line(text: string, held: boolean, started: Turn | null = null, who: Voice = 'self', heard = false, sound: Uint8Array | null = null): Promise<void> {
    // The wearer's held or typed line wins over a suggestion whose first word is not out; a spoken one, only when its turn takes over.
    if (who === 'self' && held) this.dropSuggestion(false);
    const before: Said = { talk: this.talk.recent(), lastSelf: this.talk.lastSelf(), all: this.talk.all() };
    if (heard && text.trim() !== '') this.talk.add(who, text.trim());
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    // A heard line of one word is mostly a fragment: only the wearer's, while a draft waits or a new message is up, is judged.
    const oneWord = who === 'self' && (this.draft !== null || this.shows() === 'incoming');
    if (words === 0 || (words < 2 && !held && !onlyName(text) && !oneWord)) {
      if (started) this.kill(started);
      this.calm();
      return;
    }
    const turn = started ?? this.newTurn(held, null, who);
    this.talkBefore.set(turn, before);
    if (heard && who === 'self') this.heardBy.set(turn, text.trim());
    const said = this.deps.now().getTime();
    this.recallFor(turn, text);
    // Whose voice it is, in the background, for learning and notes only: what the line does is its turn's, and stays so.
    const voice = !heard || sound === null ? null : who === 'other' ? this.matchVoice(text.trim(), sound, said) : this.matchMine(text.trim(), sound, said);
    if (sound !== null) this.listenFor(turn, who, text.trim(), sound, before);
    this.running.add(turn);
    const end = await turn.final(text);
    if (voice !== null && who === 'other' && end.kind === 'pledge') this.namePledge(turn, voice.then((v) => (v === 'wearer' ? undefined : v)));
    // A send waits while confirm still weighs another line said around it: that line may change the draft or write a message in its
    // place, and then nothing is sent.
    if (end.kind === 'sendit') await this.weighed(turn);
    this.talkBefore.delete(turn);
    this.running.delete(turn);
    this.ended(turn, end);
    if (!asked(turn, end)) this.noteLine(who, text, said, voice);
  }

  /** Until no other line is weighing what it does with the draft that waits, or this one is stopped. */
  private async weighed(turn: Turn): Promise<void> {
    for (;;) {
      const others = [...this.running].filter((t) => t !== turn && t.weighing && !this.dead.has(t));
      if (others.length === 0 || this.dead.has(turn) || this.closed) return;
      await Promise.all(others.map((t) => t.weighed));
    }
  }

  /**
   * A promise kept, held at once so the same one is not kept twice before the phone's list comes back, the newest 50 at most. An
   * open one brought up again (asked for once more) keeps its place. shown: how its card is on the lens, or null when it has none.
   */
  private kept(pledge: Pledge, shown: 'whisper' | 'answer' | null): void {
    this.open = this.open.some((p) => p.id === pledge.id)
      ? this.open.map((p) => (p.id === pledge.id ? pledge : p))
      : [...this.open, pledge].slice(-OPEN_MAX);
    if (shown) this.show(shown, [pledge.text]);
  }

  /**
   * A message the wearer sent, or one that came in, read for a promise on the side: it holds nothing up, and a failure is silent.
   * Its writer's request counts as any other, so once it is over a renewal that waits on the session's calls may go.
   */
  private readForPledge(m: ReadMessage): void {
    const deps = this.turnDeps;
    if (!deps || this.closed) return;
    void pledgeInMessage({ ...deps, open: () => this.open }, m, this.life.signal).then((pledge) => {
      if (!pledge || this.closed || this.stopped) return;
      this.kept(pledge, null);
      this.emit({ t: 'pledge', pledge, quiet: true });
    }, () => {}).finally(() => this.calm());
  }

  // the presses (a tap's `now`, a `nudge`): when the last one went to work, and one that came too soon, waiting for its gap
  private pressAt = -Infinity;
  private pressWaiting: Turn | null = null;

  /** For a promise owed to the wearer by someone the inbox has: a draft that asks them for it, which only a send sends. */
  private async nudge(id: string): Promise<void> {
    const pledge = this.open.find((p) => p.id === id);
    if (!pledge || pledge.mine || !pledge.person) {
      this.emit({ t: 'dismiss', why: 'dropped' });
      return;
    }
    const turn = this.newTurn(true);
    this.running.add(turn);
    if (!(await this.spaced(turn))) {
      this.running.delete(turn);
      return;
    }
    const end = await turn.nudge(pledge);
    this.running.delete(turn);
    this.ended(turn, end);
  }

  /** A tap on a dark lens asks who is waiting. Nothing is heard, so it answers off the record too, and takes over as a line does. */
  private async now(): Promise<void> {
    const turn = this.newTurn(true);
    this.running.add(turn);
    if (!(await this.spaced(turn))) {
      this.running.delete(turn);
      return;
    }
    const end = await turn.now();
    this.running.delete(turn);
    this.ended(turn, end);
  }

  /**
   * Whether a press goes to work: at once when the last one went PRESS_GAP_MS ago or more, else once that is up. A newer press
   * takes the place of one still waiting, and one stopped meanwhile (by a drop, a line that took over, or the session's end)
   * never goes.
   */
  private async spaced(turn: Turn): Promise<boolean> {
    const before = this.pressWaiting;
    if (before) {
      this.kill(before);
      this.running.delete(before);
    }
    this.pressWaiting = null;
    const wait = this.pressAt + PRESS_GAP_MS - this.deps.now().getTime();
    if (wait > 0) {
      this.pressWaiting = turn;
      await this.sleep(wait);
      if (this.pressWaiting === turn) this.pressWaiting = null;
    }
    if (this.dead.has(turn) || this.closed || this.stopped) return false;
    this.pressAt = this.deps.now().getTime();
    return true;
  }

  /**
   * The same line for the next of the namesakes. The draft that waits is put by meanwhile, and comes back, with its minute, when
   * the next chat gives no draft of its own: a swipe never loses it. A line or a drop that stops the turn meanwhile lets it go.
   * Words offered after a send go, the same words, to the next of the people found for that name, with no writer.
   */
  private async other(): Promise<void> {
    const waiting = this.draft;
    if (waiting !== null && this.offered?.id === waiting.id) {
      const { people } = this.offered;
      const at = people.findIndex((p) => p.chat === waiting.person.chat);
      if (people.length > 1) this.offer([...people.slice(at + 1), ...people.slice(0, at + 1)], waiting.text);
      return;
    }
    const turn = this.last;
    if (!turn || this.running.has(turn) || this.isPending(turn) || this.dead.has(turn)) return;
    const stash = this.draft;
    if (stash) this.untimer(stash.timer);
    this.draft = null;
    this.running.add(turn);
    const end = await turn.other();
    this.running.delete(turn);
    // Nothing new for the next person (no draft of its own, or a change for them that came to nothing): the draft that waited waits
    // again, and when the line put up its card meanwhile, it is shown again as it was, and the line is back on its person.
    if (stash && (end.kind !== 'draft' || end.id === stash.id)) {
      if (!this.dead.has(turn) && !this.closed) {
        this.keepDraft(stash.id, stash.person, stash.text, stash.at, { shown: stash.shown, read: stash.read, turn: stash.turn, answers: stash.answers });
        if (end.kind !== 'draft') {
          this.reshow(stash);
          turn.restored(stash.id, stash.person, stash.text);
        }
      }
      this.calm();
      return;
    }
    this.ended(turn, end);
  }

  private ended(turn: Turn, end: TurnEnd): void {
    if (this.dead.has(turn) || this.closed) return;
    switch (end.kind) {
      case 'draft': {
        this.keepDraft(end.id, end.person, end.text, this.deps.now().getTime(), { shown: this.shownDraft.get(turn), read: turn.readUpTo, turn, answers: turn.answers });
        this.drafted = this.heardBy.get(turn) ?? null;
        // A change of the draft that waited keeps whom else its words go to.
        const kept = this.also !== null && this.also.heir === turn && turn.changed ? this.also.who : null;
        this.also = end.also ? { id: end.id, who: end.also } : kept ? { id: end.id, who: kept } : null;
        this.see(end.person);
        this.carry(turn);
        break;
      }
      case 'answer': {
        if (end.person) this.see(end.person);
        this.show(turn.quiet ? 'whisper' : 'answer', [turn.answered?.answer ?? '']);
        const answered = turn.answered;
        if (answered) this.keepBefore({ ...answered, who: turn.voice, at: this.deps.now().getTime() });
        break;
      }
      case 'command': {
        // A command takes over too: the other turns stop and the draft goes. A scratch takes back what it scratched: the
        // line that wrote the draft and the command leave the talk, so what the wearer says instead is judged on its own.
        const scratched = this.draft ? this.drafted : null;
        if (!this.tookOver.has(turn)) this.takeOver(turn);
        if (end.command === 'scratch') {
          if (scratched !== null) this.talk.unsay(scratched);
          const said = this.heardBy.get(turn);
          if (said !== undefined) this.talk.unsay(said);
          this.shown = null;
          this.emit({ t: 'dismiss', why: 'scratched' });
        } else {
          this.cancelAll();
          this.setOffRecord(true);
        }
        break;
      }
      case 'asked':
        // Asked to reply with nothing to suggest: their message is up as a new message is, and the next words answer it.
        this.see(end.person);
        this.show('incoming', [end.message.text]);
        this.came = { person: end.person, text: end.message.text, message: end.message };
        break;
      case 'sendit': {
        // Only for the draft it was judged for, and only while it may still be sent: one `sendit` for one line, and nothing else.
        const judged = this.sendsDraft.get(turn);
        const d = this.draft;
        if (judged !== undefined && d?.id === judged.id && this.sendable(turn) === true && !this.doubted.has(d.id)) {
          // A newer message of theirs went on it after the line was read, so the line was not read in its light: the lens asks.
          if ((d.shown?.newer?.length ?? 0) !== judged.newer) {
            this.emit({ t: 'unsure', id: judged.id });
            break;
          }
          this.sentByVoice = { id: judged.id, at: this.deps.now().getTime() };
          this.emit({ t: 'sendit', id: judged.id });
          this.timer(() => this.calm(), SENDIT_HOLD_MS);   // with no send by then, a new message held for it may come
        }
        break;
      }
      case 'unsure': {
        // The line may mean send as well as drop: the lens asks, for the draft it was judged for while it still waits, and nothing else.
        const judged = this.sendsDraft.get(turn);
        if (judged !== undefined && this.draft?.id === judged.id) this.emit({ t: 'unsure', id: judged.id });
        break;
      }
      case 'pledge':
      case 'unchanged':
      case 'nothing':
        break;
    }
    // The newest draft put away for this line (a command puts it away just now). Going off the record lets it go, with every other
    // put away. When it is the line's own (owns), it comes back at once when the line changed nothing of it, and goes when the line
    // wrote it again or had it go to someone else instead (the new draft takes its place), scratched it, or took it back while being
    // one more message (the judge's reading, when confirm gave none). Any other way, it waits: it comes back once what stands in
    // front of it has gone and had its time on the lens (calm), a new message's draft included, or with its time over is said not sent.
    const top = this.away.at(-1);
    const mine = top !== undefined && top.by === turn;
    if (mine && end.kind === 'command' && end.command !== 'scratch') this.forgetAway();
    else if (mine && this.owns(turn, top) && end.kind === 'unchanged' && !this.lapsed(top)) this.comeBack();
    else if (mine && this.owns(turn, top) && ((end.kind === 'draft' && (turn.changes || turn.redirects)) || end.kind === 'command' || turn.takesBack)) this.dropAway();
    else {
      if (mine) top.by = null;
      // A change that came to nothing, with no draft of its own to show again (its time ran out meanwhile, or it left the lens before
      // the line took over): the card the line put up closes.
      if (end.kind === 'unchanged' && this.tookOver.has(turn)) this.emit({ t: 'dismiss', why: 'not_for_fidget' });
    }
    this.calm();
  }

  /**
   * Whether the draft put away for a line is the one the line was judged against, to change, have go to someone else or scratch: it
   * waited on the lens then, or no draft did (a scratch over an answer's card takes the newest put away). One put away before, while
   * the line was judged against another draft that left the lens before the line took over (the lens sent it, or its minute ran
   * out), is not.
   */
  private owns(turn: Turn, a: Away): boolean {
    const read = this.readOver.get(turn) ?? null;
    return read === null || read === a.id;
  }

  private setOffRecord(off: boolean): void {
    this.offRecord = off;
    this.voiceCheck.keep(this.hearsPrints() && !off);
    if (off) {
      this.dropNotes();
      this.closeEars();
      this.talk.clear();
      this.forgetBefore();
      // Nothing said before comes back as words offered to someone else, as the spoken command lets it go by taking the lens.
      this.also = null;
      this.offering = null;
      for (const stretch of Object.values(this.stretches)) {
        if (stretch.pending) this.kill(stretch.pending);
        stretch.pending = null;
      }
    }
    this.clearWaits();
    this.emit({ t: 'offrecord', off });
    this.calm();
  }

  /** The answer that went out, for a line that follows on from it within 15 seconds of when it went out; then it is gone. */
  private keepBefore(before: Before & { who: Voice; at: number }): void {
    this.forgetBefore();
    this.before = before;
    this.beforeTimer = this.timer(() => {
      this.beforeTimer = null;
      this.before = null;
    }, Math.max(0, before.at + FOLLOW_MS - this.deps.now().getTime()));
  }

  private forgetBefore(): void {
    this.before = null;
    if (this.beforeTimer === null) return;
    this.untimer(this.beforeTimer);
    this.beforeTimer = null;
  }

  // ---- speech to text ----

  private hold(on: boolean): void {
    const was = this.holding;
    this.holding = on;
    if (on) {
      this.pressedOver();   // the wearer begins a line: it wins over a suggestion still being written
      this.endHoldTail();
      if (!was) this.holdFinal = false;
      return;
    }
    if (!was) return;
    // The line said during the hold ends with it: ask for its text now, and treat it as held when it comes.
    // When the hold's line was already heard whole and nothing more is coming in, the next line is not held.
    this.endHoldTail();
    if (this.stretches.self.pending || !this.holdFinal) this.holdTail = this.timer(() => { this.holdTail = null; this.calm(); }, HOLD_TAIL_MS);
    else this.calm();
    this.ears.self.commit();
  }

  private endHoldTail(): void {
    if (this.holdTail === null) return;
    this.deps.clearTimer(this.holdTail);
    this.timers.delete(this.holdTail);
    this.holdTail = null;
  }

  /**
   * One voice's speech to text. Only the wearer's failing to open is shown as an error. With `reading`, the reading's: what it
   * hears goes there, and its close ends no line.
   */
  private ear(who: Voice, reading?: (text: string, final: boolean) => void): Ear {
    return new Ear({
      open: (on) => openScribe(
        { ...this.deps.stt, ...(who === 'other' ? { silenceSecs: Math.max(this.deps.stt.silenceSecs, OTHER_SILENCE_SECS) } : {}), key: this.deps.sttKey, keyterms: keyterms(this.turnDeps?.names ?? []) },
        this.deps.connect,
        { partial: on.partial, final: on.final, error: (kind) => { if (kind !== 'down') this.refused(); on.error(); } },
      ).catch((err: unknown) => {
        if (isRefused(err)) this.refused();
        throw err;
      }),
      now: () => this.deps.now().getTime(),
      timer: (fn, ms) => this.timer(fn, ms),
      untimer: (h) => this.untimer(h),
      heard: (text, final, turn) => {
        if (reading) reading(text, final);
        else this.heard(text, final, who, turn).catch(() => {});
      },
      failed: () => { if (who === 'self') this.emit({ t: 'error', kind: 'speech' }); },
      closed: () => { if (!reading) this.earClosed(who); },
      counted: () => { this.calls += 1; },             // the speech-to-text connect is an outbound call too
      resting: () => this.atRest(),
    });
  }

  private closeEars(): void {
    this.ears.self.close();
    this.ears.other.close();
  }

  /** A voice's speech to text has closed. A line of its that was still coming in never ends now, so it goes. */
  private earClosed(who: Voice): void {
    this.endStretch(who);
    const stretch = this.stretches[who];
    if (!stretch.pending) return;
    this.kill(stretch.pending);
    stretch.pending = null;
    this.calm();
  }

  private clearWaits(): void {
    this.ears.self.clearWait();
    this.ears.other.clearWait();
  }

  // ---- notes ----

  /**
   * Opens the wearer's memory, when the hello names him (`me`, or on an account his key), and tells the phone his notes after the
   * ready. A memory that does not answer is none: nothing is noted or recalled.
   */
  private async recollect(m: Extract<ClientMessage, { t: 'hello' }>): Promise<void> {
    const open = this.deps.memory;
    if (!open) return;
    const id = m.mode === 'account' && m.cheslyKey ? await keyId(m.cheslyKey) : m.me ?? null;
    if (id === null || this.closed) return;
    const memory = open(id);
    this.calls += 1;
    try {
      // On the sample inbox, a memory that never held a note starts with the sample's; one that cannot be seeded now stays empty,
      // and is tried again at the next session.
      if (m.mode === 'sample') await memory.seed(m.zone, this.deps.now().getTime()).catch(() => {});
      const state = await memory.state();
      if (this.closed) return;
      this.memory = memory;
      this.remembering = state.on;
      this.noteCount = state.notes.length;
      this.wearer = m.name ?? state.name;
      if (m.name !== undefined && m.name !== state.name) void memory.rename(m.name).catch(() => {});
      this.emit({ t: 'notes', notes: state.notes, on: state.on, ...(this.wearer !== null ? { name: this.wearer } : {}) });
    } catch {
      // no memory this session
      return;
    }
    await this.refreshPrints();
  }

  // ---- the voices he knows ----

  /** Whether he learns and knows voices now: his memory keeps them and he turned them on. */
  private printing(): boolean {
    return this.memory !== null && this.prints?.on === true;
  }

  /** Whether another voice's sound is kept for its print: he knows voices and there is an embedder to give prints. */
  private hearsPrints(): boolean {
    return this.printing() && this.deps.embed !== undefined;
  }

  /**
   * The voices his memory keeps, asked again, and told to the phone while they are on, or when the wearer just turned them off (told:
   * the phone shows them off until it hears otherwise, so with them off nothing goes out). learned: a name among them the phone did
   * not have yet, which it may show as new. A memory that does not keep voices tells nothing.
   */
  private async refreshPrints(told = false): Promise<void> {
    const memory = this.memory;
    if (memory === null || !memory.prints || this.closed) return;
    try {
      const before = new Set(this.prints?.known.map((k) => k.id) ?? []);
      const had = this.prints !== null;
      // A line may settle while the answer is on its way, its change still being written to the memory: the memory is asked once
      // what the lines changed is written, and asked again when a line settled meanwhile, so no older picture replaces a newer one.
      let now: Prints;
      for (let tries = 0; ; tries += 1) {
        const writes = this.voiceWrites;
        await writes;
        now = await memory.prints();
        if (this.closed) return;
        if (writes === this.voiceWrites || tries >= 3) break;
      }
      if (!had && now.on) this.deps.wakeEmbedder?.();
      this.prints = now;
      if (!had) this.learnWearer();
      this.voiceCheck.keep(this.hearsPrints() && !this.offRecord);
      if (!now.on && !told) return;
      const fresh = had ? now.known.find((k) => !before.has(k.id)) : undefined;
      this.emit({ t: 'prints', on: now.on, known: now.known, heard: now.heard, ...(fresh ? { learned: fresh.name } : {}) });
    } catch {
      // the voices are not known this session
    }
  }

  private printsOn(on: boolean): void {
    const memory = this.memory;
    if (memory === null || !memory.printsOn) return;
    if (this.prints !== null) this.prints = { ...this.prints, on };
    if (on) this.deps.wakeEmbedder?.();
    this.voiceCheck.keep(this.hearsPrints() && !this.offRecord);
    void memory.printsOn(on).then(() => this.refreshPrints(true), () => {});
  }

  private unprint(id?: string): void {
    const memory = this.memory;
    if (memory === null || !memory.unprint) return;
    if (this.prints !== null) this.prints = { ...this.prints, kept: id === undefined ? [] : this.prints.kept.filter((c) => c.id !== id) };
    void memory.unprint(id).then(() => this.refreshPrints(), () => {});
  }

  private whois(id: string, name: string): void {
    const memory = this.memory;
    if (memory === null || !memory.whois || !this.printing()) return;
    void memory.whois(id, name, this.turnDeps?.names ?? []).then(() => this.refreshPrints(), () => {});
  }

  /**
   * A promise kept from a line in another voice, owed to the wearer and naming nobody: once that voice is known to be someone he
   * knows, the promise is theirs ("Leo promised you"), its words written again with their name by the note model, with their chat
   * when the inbox has them, kept and told to the phone with no card of its own. Nothing when the voice is not known, or the promise
   * was forgotten meanwhile.
   */
  private namePledge(turn: Turn, voice: Promise<Heard['voice'] | undefined>): void {
    const p = this.pledged.get(turn);
    if (p === undefined || p.mine || p.name !== null) return;
    void voice.then(async (v) => {
      if (!v?.name || this.closed || this.offRecord || !this.open.some((o) => o.id === p.id)) return;
      const about = this.prints?.known.find((k) => k.id === v.id)?.about ?? null;
      const inbox = this.inbox;
      const found = inbox !== null && about !== null ? await personFor(inbox, this.turnDeps?.names ?? [], about).catch(() => null) : null;
      if (this.closed || !this.open.some((o) => o.id === p.id)) return;
      const text = (await this.memory?.restate?.(p.text, v.name).catch(() => null)) ?? p.text;
      if (this.closed || !this.open.some((o) => o.id === p.id)) return;
      const named: Pledge = { ...p, text: text.trim() === '' ? p.text : text.trim().slice(0, 200), name: v.name, person: found === null ? null : toPerson(found, 0) };
      this.kept(named, null);
      this.emit({ t: 'pledge', pledge: named, quiet: true });
    }, () => {});
  }

  /**
   * Whose voice a line in another voice was, matched in the background against the voices he keeps: a kept voice (named or not),
   * a voice heard for the first time (held unnamed when the line has enough sound), or undefined for someone he could not tell. Never
   * off the record, while the session rests, or with voices off; never on the lens's path.
   */
  private matchVoice(text: string, sound: Uint8Array, at: number): Promise<Told> | null {
    const memory = this.memory;
    const prints = this.prints;
    const embed = this.deps.embed;
    if (memory === null || prints === null || embed === undefined || !this.printing() || this.offRecord || this.atRest() || this.printLines >= PRINT_LINES_MAX) return null;
    this.printLines += 1;
    const printed = linePrint(sound, embed, (fn, ms) => this.timer(fn, ms), (h) => this.untimer(h));
    const told = this.settling.then(() => printed).then((p) => this.settle(p, text, at, memory));
    this.settling = told.catch(() => undefined);
    return told.catch(() => undefined);
  }

  /**
   * One line's voice, told against the voices as they are now and applied at once, with nothing awaited in between: the next line is
   * told against what this one left. Its writes to the memory follow those of the lines before it.
   */
  private settle(p: LinePrint, text: string, at: number, memory: Memory): Told {
    const now = this.prints;
    if (this.closed || now === null || !this.printing() || this.offRecord) return undefined;
    // Too short, or no print: someone, and nothing is kept of it.
    if (p.kind !== 'print') return undefined;
    // His own voice, taken for another by the tag: no voice is made of it, and no voice takes it.
    if (now.wearer && isWearer(p.print, { id: 'wearer', print: now.wearer.print, secs: now.wearer.secs })) return 'wearer';
    return this.settleOther(p.print, p.secs, text, at, memory);
  }

  /** A line in a voice not his, told against the voices of the memory and applied at once (see settle). */
  private settleOther(print: Float32Array, secs: number, text: string, at: number, memory: Memory): Told {
    const now = this.prints!;
    const heard = tell(print, secs, now.kept, this.present);
    // Not clearly one voice: someone, and nothing is kept of it.
    if (heard.kind === 'unsure' || heard.kind === 'short' || heard.kind === 'none') return undefined;
    const write = (w: () => Promise<void> | undefined) => this.write(w);
    if (heard.kind === 'new') {
      if (!memory.heardVoice) return undefined;
      // A voice's id is its own, never one of the session's: learning a voice changes no id the lens is given.
      const fresh = crypto.randomUUID();
      this.present.add(fresh);
      this.prints = { ...now, kept: [{ id: fresh, name: null, print: heard.print, secs: heard.secs }, ...now.kept] };
      write(() => memory.heardVoice?.(fresh, text, at, { print: heard.print, secs: heard.secs }));
      return { id: fresh, name: null };
    }
    const kept = now.kept.find((c) => c.id === heard.id);
    if (kept === undefined) return undefined;
    this.present.add(kept.id);
    // The latest heard first; a line that joins the voice grows its print.
    const grown = heard.joins ? joined(kept.print, kept.secs, heard.print, heard.secs) : null;
    let next: KeptVoice = grown === null ? kept : { ...kept, ...grown };
    let rest = now.kept.filter((c) => c !== kept);
    write(() => memory.again?.(kept.id, text, at, grown));
    // A voice that grew may now match another voice of this conversation that has no name: they were one voice, split.
    if (grown !== null && memory.fold) {
      for (const other of foldsInto(next, rest.filter((o) => this.present.has(o.id) && o.name === null))) {
        const both = joined(next.print, next.secs, other.print, other.secs);
        next = { ...next, ...both };
        rest = rest.filter((o) => o !== other);
        this.present.delete(other.id);
        this.folded.set(other.id, next.id);
        const into = next.id;
        write(() => memory.fold?.(into, other.id, both));
      }
    }
    this.prints = { ...now, kept: [next, ...rest] };
    return { id: kept.id, name: kept.name };
  }

  /** A change to the voices, written to the memory after those before it. */
  private write(w: () => Promise<void> | undefined): void {
    this.voiceWrites = this.voiceWrites.then(w).catch(() => {});
  }

  /**
   * A line counted as his, while he has a print: settled in the same chain as the other voices' lines. Surely him, it grows his print.
   * Clearly not him (a browser, or the simulator, tags no voice), it is learned, named and noted as the line of another voice, by
   * settleOther, and nothing else: its turn already ran as his, and who may write, change, send or drop is the same as without any
   * print. With no print of his, no line of his is embedded.
   */
  private matchMine(text: string, sound: Uint8Array, at: number): Promise<Told> | null {
    const memory = this.memory;
    const embed = this.deps.embed;
    if (memory === null || this.prints?.wearer == null || embed === undefined || !this.printing() || this.offRecord || this.atRest() || this.printLines >= PRINT_LINES_MAX) return null;
    this.printLines += 1;
    const printed = linePrint(sound, embed, (fn, ms) => this.timer(fn, ms), (h) => this.untimer(h));
    const told = this.settling.then(() => printed).then((p): Told => {
      const now = this.prints;
      const wearer = now?.wearer;
      if (this.closed || now == null || !wearer || !this.printing() || this.offRecord || p.kind !== 'print') return undefined;
      if (cosine(p.print, wearer.print) >= GROW_BAR) {
        const grown = joined(wearer.print, wearer.secs, p.print, p.secs);
        this.prints = { ...now, wearer: { ...wearer, ...grown } };
        this.write(() => memory.growWearer?.(grown.print, grown.secs));
        return undefined;
      }
      if (notWearer(p.print, p.secs, { id: 'wearer', print: wearer.print, secs: wearer.secs })) return this.settleOther(p.print, p.secs, text, at, memory);
      return undefined;
    });
    this.settling = told.catch(() => undefined);
    return told.catch(() => undefined);
  }

  /**
   * The wearer's print from the voice he taught: made when a session that knows voices is given a clip it has no print of (known by a
   * hash of the clip, never by the clip), in the same chain as the lines; forgot: he forgot his voice, and the print goes too.
   */
  private learnWearer(forgot = false): void {
    const memory = this.memory;
    if (forgot && memory !== null) {
      if (this.prints?.wearer) this.prints = { ...this.prints, wearer: null };
      this.write(() => memory.forgetWearer?.());
      return;
    }
    const clip = this.voiceCheck.wearer;
    if (memory === null || this.prints === null || clip === null) return;
    const embed = this.deps.embed;
    if (embed === undefined || !this.printing() || !memory.teachWearer) return;
    const hashed = crypto.subtle.digest('SHA-256', clip.slice().buffer as ArrayBuffer).then((d) => [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''));
    const printed = hashed.then((hash) => (this.prints?.wearer?.hash === hash ? null : linePrint(clip, embed, (fn, ms) => this.timer(fn, ms), (h) => this.untimer(h)).then((p) => ({ hash, p }))));
    this.settling = this.settling.then(() => printed).then((made) => {
      const now = this.prints;
      if (made === null || now === null || this.closed || this.voiceCheck.wearer !== clip || made.p.kind !== 'print') return;
      const { print, secs } = made.p;
      this.prints = { ...now, wearer: { print, secs, hash: made.hash } };
      this.write(() => memory.teachWearer?.(made.hash, print, secs));
    }).catch(() => undefined);
  }

  /** A line's voice as the conversation knows it now: a voice taken into another is that other, by the name it has now. */
  private voiceNow(voice: NonNullable<Heard['voice']>): NonNullable<Heard['voice']> {
    let id = voice.id;
    for (let hops = 0; this.folded.has(id) && hops < 50; hops += 1) id = this.folded.get(id)!;
    if (id === voice.id) return voice;
    return { id, name: this.prints?.kept.find((k) => k.id === id)?.name ?? null };
  }

  /**
   * A line heard, or typed (the wearer's), once judged, is held for the next pass: never off the record, and not while notes are
   * off. A line that was a request to him (asked()) is not.
   */
  private noteLine(who: Voice, text: string, at: number, voice: Promise<Told> | null = null): void {
    if (this.memory === null || !this.remembering || this.offRecord || text.trim() === '') return;
    const line: Heard = { who, text: text.trim(), at };
    this.toNote.push(line);
    if (voice !== null) this.voiced.set(line, voice);
    if (this.toNote.length > NOTE_LINES_MAX) this.voiced.delete(this.toNote.shift()!);
    if (this.noteTimer !== null) this.untimer(this.noteTimer);
    const since = this.deps.now().getTime() - this.toNote[0].at;
    this.noteTimer = this.timer(() => { this.noteTimer = null; this.pass(); }, since >= NOTE_EVERY_MS ? 0 : NOTE_PAUSE_MS);
  }

  /** The lines held for the next pass go unread. */
  private dropNotes(): void {
    this.toNote = [];
    this.voiced.clear();
    if (this.noteTimer !== null) this.untimer(this.noteTimer);
    this.noteTimer = null;
  }

  /**
   * A pass: the lines held go to the memory, which writes none to three notes from them; each new one goes to the phone. Not while
   * the session rests, past PASSES_MAX, or while a pass is out (its lines wait for the next). closing: the session's last, which
   * the object is kept alive for and whose notes reach the phone at its next session.
   */
  private pass(closing = false): void {
    const memory = this.memory;
    if (memory === null || this.toNote.length === 0 || this.passing || this.passes >= PASSES_MAX || this.atRest() || !this.remembering) return;
    const held = this.toNote;
    const voiced = new Map(this.voiced);
    this.dropNotes();
    this.passes += 1;
    this.calls += 1;
    this.passing = true;
    const ctx = { name: this.wearer, people: this.turnDeps?.names ?? [], now: this.deps.now().getTime(), zone: this.turnDeps?.zone ?? 'UTC' };
    const printing = this.printing();
    // While he knows voices, each line in another voice waits for its voice (PRINT_WAIT_MS at most) and the pass is told whose it was.
    const noted = printing ? Promise.all(held.map(async (l) => {
      const v = voiced.get(l);
      const told = v === undefined ? undefined : await this.within(v, PRINT_WAIT_MS);
      // A line counted as another voice's that is his is the wearer's line; one counted as his that is clearly someone else's is that
      // voice's line. Only the pass is told so.
      if (told === 'wearer') return { who: 'self' as const, text: l.text, at: l.at };
      return told ? { ...l, who: 'other' as const, voice: this.voiceNow(told) } : l;
    })).then(async (lines) => {
      // What the lines' voices changed is in the memory before it writes their notes.
      await this.voiceWrites;
      return memory.note(lines, { ...ctx, prints: true });
    }) : memory.note(held, ctx);
    const work = noted.then((notes) => {
      this.noteCount += notes.length;
      for (const note of notes) this.emit({ t: 'noted', note });
      if (printing) return this.refreshPrints();
    }, () => {}).finally(() => { this.passing = false; });
    if (closing) this.deps.keepAlive?.(work);
  }

  /** The notes that bear on a line, for a writer that asks now: what the search found, waited for RECALL_WAIT_MS at most. */
  private notesFor(turn: Turn): Promise<Note[]> {
    const found = this.recalls.get(turn);
    return found === undefined ? Promise.resolve([]) : this.within(found, RECALL_WAIT_MS).then((n) => n ?? []);
  }

  /** The newest notes about a person or naming them, at most BRIEF_MAX, for a question about that person; RECALL_WAIT_MS at most. */
  private briefOf(name: string): Promise<Note[]> {
    const memory = this.memory;
    if (memory === null || this.noteCount === 0 || this.atRest()) return Promise.resolve([]);
    this.calls += 1;
    return this.within(memory.about([name], BRIEF_MAX), RECALL_WAIT_MS).then((n) => n ?? []);
  }

  /** The search for the notes that bear on a line, started as it ends, beside its judge; RECALL_MAX_MS at most, else none. */
  private recallFor(turn: Turn, text: string): void {
    const memory = this.memory;
    if (memory === null || this.noteCount === 0 || this.atRest() || text.trim() === '') return;
    this.calls += 1;
    const low = text.toLowerCase();
    const names = (this.turnDeps?.names ?? []).filter((n) => {
      const first = n.split(/\s+/)[0]?.toLowerCase() ?? '';
      return first.length > 1 && new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'u').test(low);
    });
    this.recalls.set(turn, this.within(memory.recall(text.trim(), names, this.deps.now().getTime()), RECALL_MAX_MS).then((n) => n ?? []));
  }

  // ---- whose voice ----

  /**
   * Starts the check of whose voice a whole line is in, beside its judge: for the wearer's line, kept for its turn; for another voice's
   * (unless VOICE_RESCUE is "0"), a line that sounds like his clip is read once more as his (rescue). Not while the session rests.
   */
  private listenFor(turn: Turn, who: Voice, heard: string, sound: Uint8Array, before: Said): void {
    if (!this.voiceCheck.taught || this.atRest() || (who === 'other' && this.deps.voiceRescue === false)) return;
    if (this.mode === 'sample') this.heardAudio(this.voiceCheck.clipBytes + sound.length);
    const sounds = this.voiceCheck.check(sound);
    if (who === 'self') {
      this.checks.set(turn, { sounds, at: this.deps.now().getTime(), heard });
      return;
    }
    void sounds.then((s) => {
      if (s === 'like') this.rescue(heard, before).catch(() => {});
    });
  }

  /**
   * Whether a line of the wearer's that would do something only he may cause goes on. With no check for it (no voice taught, typed,
   * held), at once. A message shows at once, and when the check says it does not sound like him its draft gets the question and is
   * not sent until he says yes. A send, a drop, a change or a stop waits for the check, DOUBT_WAIT_MS after the line at most: when it
   * does not sound like him the lens asks, and with no answer from the check it goes on by the tag alone.
   */
  private mine(turn: Turn, does: Does): Promise<boolean> | true {
    const known = this.answered.get(turn);
    if (known !== undefined) return Promise.resolve(known);
    const c = this.checks.get(turn);
    if (c === undefined) return true;
    if (does === 'write') {
      void c.sounds.then((s) => {
        if (s !== 'unlike' || this.closed) return;
        const id = this.shownDraft.get(turn)?.id;
        if (id !== undefined) this.doubtDraft(id, c.heard);
        else if (!this.dead.has(turn)) this.doubtLater.set(turn, c.heard);
      });
      return true;
    }
    return this.within(c.sounds, c.at + DOUBT_WAIT_MS - this.deps.now().getTime()).then((s) => {
      if (s !== 'unlike' || this.dead.has(turn) || this.closed) return true;
      return this.askOnce(turn, does, c.heard);
    });
  }

  /** What a promise gives within this long, or null. */
  private within<T>(p: Promise<T>, ms: number): Promise<T | null> {
    return new Promise((resolve) => {
      const h = this.timer(() => resolve(null), Math.max(0, ms));
      p.then((v) => { this.untimer(h); resolve(v); }, () => { this.untimer(h); resolve(null); });
    });
  }

  /** Asks the lens about a line once: the answer holds for the rest of its turn. */
  private askOnce(turn: Turn, does: Does, heard: string): Promise<boolean> {
    const known = this.answered.get(turn);
    if (known !== undefined) return Promise.resolve(known);
    if (this.dead.has(turn) || this.closed) return Promise.resolve(false);
    // A send, a drop or a change is about the draft that waits: the question stands over it.
    const over = does === 'send' ? this.sendsDraft.get(turn)?.id ?? this.draft?.id ?? null
      : does === 'drop' || does === 'change' ? this.draft?.id ?? null : null;
    return this.ask(turn, does, heard, over).then((yes) => {
      this.answered.set(turn, yes);
      return yes;
    });
  }

  /**
   * "Was that you?", for the lens. It never lights the lens by itself: the lens shows it under the draft it is about when that draft
   * is up, and otherwise holds it unseen until a tap on the dark lens. Until the lens says it shows it, it keeps nothing waiting, and
   * WHOSE_HELD_MS is a no; once shown, no whisper starts and no new message takes the lens, and WHOSE_MS without an answer is a no. A
   * newer question answers the one open "no".
   */
  private ask(turn: Turn | null, does: Does, heard: string, draft: string | null): Promise<boolean> {
    this.question?.answer(false);
    const id = this.deps.newId();
    return new Promise<boolean>((resolve) => {
      let timer = this.timer(() => q.answer(false), WHOSE_HELD_MS);
      const q: Question = {
        id, turn, draft, does, held: true,
        shown: () => {
          if (this.question !== q || !q.held) return;
          q.held = false;
          this.untimer(timer);
          timer = this.timer(() => q.answer(false), WHOSE_MS);
        },
        answer: (yes) => {
          if (this.question !== q) return;
          this.question = null;
          this.untimer(timer);
          resolve(yes);
          this.calm();
        },
      };
      this.question = q;
      this.emit({ t: 'whose', id, heard, does, ...(draft !== null ? { draft } : {}) });
    });
  }

  /** A question is up on the lens. One the lens only holds keeps nothing waiting. */
  private asking(): boolean {
    return this.question !== null && !this.question.held;
  }

  /** The lines being worked on, but the one whose question the lens only holds: it keeps nothing waiting. */
  private working(): Turn[] {
    const held = this.question?.held === true ? this.question.turn : null;
    return [...this.running].filter((t) => t !== held);
  }

  /**
   * A message written from a line that does not sound like the wearer: its draft is asked about, and until he says yes it cannot be
   * sent, by a tap or by his voice. No: nothing was done, and the draft goes, on the lens or put away.
   */
  private doubtDraft(id: string, heard: string): void {
    if (this.closed || (this.draft?.id !== id && this.lastDraft?.id !== id && !this.away.some((a) => a.id === id))) return;
    this.doubted.add(id);
    void this.ask(null, 'write', heard, id).then((yes) => {
      this.doubted.delete(id);
      if (yes || this.closed) return;
      if (this.draft?.id === id) this.forgetDraft();
      const away = this.away.find((a) => a.id === id);
      if (away !== undefined) {
        this.untimer(away.timer);
        this.away = this.away.filter((a) => a !== away);
      }
      this.calm();
    });
  }

  /**
   * Another voice's line that sounds like the wearer's clip: read once more as his. When it would do something only he may cause, the
   * lens asks "Was that you?" with its words, and only his tap makes it his: then it runs as his own line would. Anything else does
   * nothing; the line in its own voice runs as it does without a voice taught.
   */
  private async rescue(text: string, before: Said): Promise<void> {
    if (this.closed || !this.inbox || this.stopped || this.offRecord) return;
    const turn = this.newTurn(false, null, 'self', text);
    this.talkBefore.set(turn, before);
    this.heardBy.set(turn, text);
    this.running.add(turn);
    const end = await turn.final(text);
    if (end.kind === 'sendit') await this.weighed(turn);
    this.talkBefore.delete(turn);
    this.running.delete(turn);
    this.ended(turn, end);
  }

  // ---- the draft and the send ----

  /**
   * Keeps a draft as the one that waits, with the draft event the lens was given for it (the one just out, unless another is given),
   * the line that wrote it and the message of theirs it answers.
   */
  private keepDraft(
    id: string, person: InboxPerson, text: string, at: number,
    given: { shown?: DraftEvent | null; read?: string | null; turn?: Turn | null; answers?: Bubble | null } = {},
  ): void {
    const shown = given.shown !== undefined ? given.shown : this.lastDraft?.id === id ? this.lastDraft : null;
    this.forgetDraft();
    const left = Math.max(0, at + DRAFT_LIFE_MS - this.deps.now().getTime());
    const timer = this.timer(() => {
      // Its minute is over. On the lens it goes, and a new message that waits behind it may come; put away, the lens says once in
      // its turn that it was not sent.
      if (this.draft?.id === id) this.draft = null;
      else if (!this.away.some((a) => a.id === id)) return;
      this.calm();
    }, left);
    this.draft = { id, person, text, at, timer, shown, read: given.read ?? null, turn: given.turn ?? null, answers: given.answers ?? null };
    // Once it has had its time to read, who wrote meanwhile goes on its card.
    this.timer(() => this.calm(), Math.max(0, at + readMs([text]) + LENS_SLACK_MS - this.deps.now().getTime()));
  }

  /**
   * After the draft that waits has had its time to read, with nothing of the wearer's going on (no line, no press, no send, not just
   * sent by voice), the other people whose new messages wait for it are named on its card while the lens still shows it: the same
   * draft shown again. Their messages come once it has gone, and never take the lens from it, since a card change stops a send
   * window running there.
   */
  private wroteOnDraft(): void {
    const d = this.draft;
    if (d === null || d.shown === null || !this.stillUp(d)) return;
    const now = this.deps.now().getTime();
    const theirs = this.stretches.other.pending;
    const voiced = this.sentByVoice !== null && this.sentByVoice.id === d.id && now - this.sentByVoice.at < SENDIT_HOLD_MS;
    if (now < d.at + readMs([d.text]) + LENS_SLACK_MS || voiced || this.holding || this.holdTail !== null || this.stretches.self.pending !== null
      || (theirs !== null && this.tookOver.has(theirs)) || this.working().length > 0 || this.sending > 0 || this.offRecord) return;
    const named = d.shown.wrote ?? [];
    const more = [...this.arrivals.values()].filter((a) => a.person.chat !== d.person.chat && !named.some((p) => p.chat === a.person.chat));
    if (more.length === 0) return;
    d.shown = { ...d.shown, wrote: [...named, ...more.map((a) => toPerson(a.person, 0))] };
    this.emit(d.shown);
  }

  /**
   * A new message in the chat of the draft the wearer asked for: it goes on that draft at once, the same draft shown again with
   * the message above it, never as what it answers, and no card of its own. Never while a send is out. A send window that this
   * stops on the lens is stopped on purpose: the wearer taps again, with her message in view. Once the lens has let the draft go
   * (its last seconds here), the message waits, and comes as a card of its own when the draft goes.
   */
  private onDraft(): void {
    const d = this.draft;
    if (d === null || d.shown === null || this.sending > 0 || this.suggestion?.id === d.id || !this.stillUp(d)) return;
    const a = this.arrivals.get(d.person.chat);
    // One its writer read already came before it was written: it waits, as any new message does, for the draft to go.
    if (a === undefined || (d.read !== null && Date.parse(a.message.at) <= Date.parse(d.read))) return;
    this.arrivals.delete(d.person.chat);
    d.shown = { ...d.shown, newer: [...(d.shown.newer ?? []), bubble(a.message)] };
    if (this.sentByVoice?.id === d.id) this.sentByVoice = null;
    this.see(d.person);
    this.emit(d.shown);
  }

  /**
   * Whether the lens still shows the draft that waits once an event sent now has landed there: it lets a draft go DRAFT_LENS_MS
   * after its first showing, the server only at DRAFT_LIFE_MS, for a send begun in its last seconds.
   */
  private stillUp(d: Waiting): boolean {
    return this.deps.now().getTime() + LAND_MS < d.at + DRAFT_LENS_MS;
  }

  /**
   * The draft a line wrote in place of the one it put away, in the same chat (that draft changed, or a new message to them): their
   * messages that stood above the old one and that it does not answer stand above it too, the same draft shown again at once. Her
   * message stays in view, and in what decides a "Send it.".
   */
  private carry(turn: Turn): void {
    const was = this.replaced.get(turn);
    this.replaced.delete(turn);
    const d = this.draft;
    if (was === undefined || d === null || d.shown === null || d.person.chat !== was.chat) return;
    const answered = [...(d.shown.more ?? []), ...(d.shown.answers === undefined ? [] : [d.shown.answers])];
    const left = was.newer.filter((m) => !answered.some((a) => a.at === m.at && a.text === m.text));
    if (left.length === 0) return;
    d.shown = { ...d.shown, newer: left };
    this.emit(d.shown);
  }

  private forgetDraft(): void {
    if (!this.draft) return;
    this.deps.clearTimer(this.draft.timer);
    this.timers.delete(this.draft.timer);
    this.draft = null;
  }

  /**
   * A line of the wearer's takes over the lens: the draft that waits leaves it, put away for that line in front of those put away
   * before it, and its minute runs on. With none on the lens, the newest put away already waits for that line instead; whether the
   * line may scratch it is owns(). His suggestion for a new message is shown only over that message, so it goes, unless the line
   * writes it again: then it comes back if the change comes to nothing.
   */
  private putAway(turn: Turn): void {
    const d = this.draft;
    if (d) {
      this.draft = null;
      this.away.push({ ...d, by: turn, also: this.also?.id === d.id ? this.also : null });
    }
    if (this.away.at(-1)?.shown?.arrived === true && !turn.changes) this.dropAway();
    const top = this.away.at(-1);
    if (top) top.by = turn;
  }

  /** Every draft put away goes. */
  private forgetAway(): void {
    if (this.backTimer !== null) this.untimer(this.backTimer);
    this.backTimer = null;
    for (const a of this.away) this.untimer(a.timer);
    this.away = [];
  }

  /** The newest draft put away goes; those behind it wait on, the next of them now in front. */
  private dropAway(): void {
    const a = this.away.pop();
    if (!a) return;
    if (this.backTimer !== null) this.untimer(this.backTimer);
    this.backTimer = null;
    this.untimer(a.timer);
  }

  /**
   * The newest draft put away comes back to the lens as it was first shown, the same id and words, for the rest of its minute: `age`
   * tells the lens how long ago that was. The line that wrote it is the one `other` moves on again, and the one a scratch takes
   * back out of the talk; whom else its words go to are offered them after its send. Those put away behind it wait for it to go.
   */
  private comeBack(): void {
    const a = this.away.pop();
    if (!a) return;
    if (this.backTimer !== null) this.untimer(this.backTimer);
    this.backTimer = null;
    const { by: _by, also, ...waiting } = a;
    this.draft = waiting;
    if (also !== null) this.also = { id: also.id, who: also.who };
    this.drafted = a.turn ? this.heardBy.get(a.turn) ?? null : null;
    if (a.turn) this.last = a.turn;
    this.see(a.person);
    this.reshow(a);
  }

  /**
   * The draft that waits, shown again as it was first shown, after a line's card took its place: `age` tells the lens how long ago
   * it was first shown. His suggestion for a new message comes back as a draft of its own, since that card stands where her message was.
   */
  private reshow(w: Waiting): void {
    const { arrived: _arrived, ...shown }: DraftEvent = w.shown ?? { t: 'draft', id: w.id, person: toPerson(w.person, 0), text: w.text };
    this.emit({ ...shown, age: this.deps.now().getTime() - w.at });
  }

  /**
   * The newest draft put away whose time on the lens ran out while it was away (it could come back for less than BACK_MIN_MS): the
   * lens says once, in its place, that it was not sent. The next put away behind it waits for that card's time.
   */
  private notSent(): void {
    const a = this.away.pop();
    if (!a) return;
    if (this.backTimer !== null) this.untimer(this.backTimer);
    this.backTimer = null;
    this.untimer(a.timer);
    this.see(a.person);
    this.emit({ t: 'lapsed', id: a.id, person: toPerson(a.person, 0), text: a.text });
    this.bringBack();
  }

  /** Whether a draft put away could come back only for less than BACK_MIN_MS of its time on the lens, or none of it. */
  private lapsed(a: Waiting): boolean {
    return this.deps.now().getTime() + BACK_MIN_MS > a.at + DRAFT_LENS_MS;
  }

  /**
   * The newest draft put away comes back, for the rest of its minute, once the line that put it away is over, no draft stands in
   * front of it, and what was last on the lens (an answer, a card that says it found nothing, a promise, the card of a send or a
   * drop) has had its time: when nothing of the wearer's is going on and he is on the record. One whose time ran out meanwhile is
   * said not sent, in its place. A new message that waits comes after it.
   */
  private bringBack(): void {
    const a = this.away.at(-1);
    if (!a || this.closed || this.stopped || this.offRecord) return;
    if (a.by !== null && !this.dead.has(a.by)) return;
    if (this.draft !== null || this.sending > 0 || this.holding || this.holdTail !== null || this.stretches.self.pending !== null || this.working().length > 0) return;
    const s = this.shown;
    const left = Math.max(this.restUntil, s ? s.at + s.ms : 0) - this.deps.now().getTime();
    if (left > 0) {
      if (this.backTimer === null) this.backTimer = this.timer(() => { this.backTimer = null; this.calm(); }, left);
      return;
    }
    if (this.lapsed(a)) this.notSent();
    else this.comeBack();
  }

  private async send(id: string): Promise<void> {
    // A draft whose question is open is not sent: the lens takes its tap as the answer, and a send that crossed the question fails.
    if (this.doubted.has(id)) {
      this.emit({ t: 'failed', id, certain: true });
      return;
    }
    const d = this.draft;
    if (!d || d.id !== id || this.deps.now().getTime() - d.at >= DRAFT_LIFE_MS) {
      this.emit({ t: 'dismiss', why: 'dropped' });
      return;
    }
    this.forgetDraft();
    this.sending += 1;
    try {
      await this.deliver(d, this.inbox!);
    } finally {
      this.sending -= 1;
      this.calm();
    }
  }

  private async deliver(d: Waiting, inbox: Inbox): Promise<void> {
    this.emit({ t: 'sending', id: d.id });
    let sent: { id: string; delivery: Delivery };
    try {
      sent = await inbox.send(d.person.chat, d.text, d.id);   // the draft id is the idempotency key
    } catch (err) {
      if (err instanceof InboxError && err.kind === 'limit') {
        this.emit({ t: 'error', kind: 'send_limit', ...(err.retryIn !== undefined ? { retryIn: err.retryIn } : {}) });
      } else if (err instanceof InboxError && (err.kind === 'key' || err.kind === 'scope' || err.kind === 'plan')) {
        this.emit({ t: 'error', kind: cheslyKind(err) });
      } else {
        this.emit({ t: 'failed', id: d.id, certain: false });
      }
      return;
    }

    let status = sent.delivery;
    for (let waited = 0; status.status === 'queued' && waited < POLL_FOR_MS; waited += POLL_MS) {
      await this.sleep(POLL_MS);
      if (this.closed) return;
      try {
        status = await inbox.delivery(sent.id);
      } catch {
        status = { status: 'failed', certain: false };
      }
    }
    if (settled(status)) {
      // A new message of that chat that waits and is no newer than the newest message the draft answered was answered by it.
      const answered = d.shown?.answers?.at;
      const queued = this.arrivals.get(d.person.chat);
      if (answered !== undefined && queued !== undefined && Date.parse(queued.message.at) <= Date.parse(answered)) this.arrivals.delete(d.person.chat);
      this.see(d.person);
      this.shown = null;
      this.emit({ t: 'sent', id: d.id, at: this.deps.now().toISOString(), sample: inbox.sample });
      this.readForPledge({ from: 'sent', other: d.person, text: d.text, at: this.deps.now(), id: sent.id, answers: d.answers });
      this.offerAfter(d);
    } else {
      this.emit({ t: 'failed', id: d.id, certain: status.status === 'failed' ? status.certain : false });
    }
  }

  /**
   * After a send, the same words for whom else the wearer's line had them go to, when the judge read someone: a new draft for a
   * tap, once the sent card has stood. Only a tap or the wearer's own words send it.
   */
  private offerAfter(d: Waiting): void {
    const also = this.also;
    if (also?.id !== d.id) return;
    this.also = null;
    const o: Offering = { people: null, text: d.text, at: this.deps.now().getTime() };
    this.offering = o;
    void also.who.then((people) => {
      if (this.offering !== o) return;
      if (people.length === 0 || this.closed || this.stopped) {
        this.offering = null;
        return;
      }
      o.people = people;
      this.calm();
    }, () => {
      if (this.offering === o) this.offering = null;
    });
  }

  /**
   * The words offered after a send, once nothing else goes on and the sent card has stood: let go when that takes longer than
   * LENS_LIFE_MS. They carry on the line just sent, so they come before the drafts put away behind its draft, which wait for them.
   */
  private offerNext(): void {
    const o = this.offering;
    if (o === null || o.people === null || this.closed || this.stopped || this.goingOn() || this.resting()) return;
    this.offering = null;
    if (this.deps.now().getTime() - o.at > LENS_LIFE_MS) return;
    this.offer(o.people, o.text);
  }

  /** The words, as a new draft to the first of these people, for a tap: the others, its namesakes, are a swipe up away. */
  private offer(people: InboxPerson[], text: string): void {
    const [person] = people;
    if (person === undefined) return;
    const id = this.deps.newId();
    this.see(person);
    this.emit({ t: 'draft', id, person: toPerson(person, people.length - 1), text });
    this.keepDraft(id, person, text, this.deps.now().getTime());
    this.offered = { id, people };
  }

  // ---- new messages ----

  /** The recent direct chats and who is picked, for the phone page. A failed read sends nothing: the page keeps what it has. */
  private async chats(): Promise<void> {
    const inbox = this.inbox;
    if (!inbox) return;
    let recent: InboxPerson[];
    try {
      recent = await inbox.recent(CHATS_SHOWN);
    } catch {
      return;
    }
    this.emit({ t: 'chats', people: recent.map((p) => toPerson(p, 0)), picked: this.picked });
  }

  /** Listens for new messages for as long as the session lives. Its waits are the session's timers. */
  private watch(inbox: Inbox): void {
    inbox.watch((a) => this.arrive(a), {
      signal: this.life.signal,
      after: (ms, fn) => {
        const h = this.timer(fn, ms);
        return () => {
          this.deps.clearTimer(h);
          this.timers.delete(h);
        };
      },
    });
  }

  private isPicked(chat: string): boolean {
    return this.picked === 'all' || this.picked.includes(chat);
  }

  /** A new message from someone picked waits its turn: only the newest of each chat is kept. Any new message may let a renewal go. */
  private arrive(a: Arrival): void {
    if (this.closed || this.stopped) return;
    if (!a.message.mine && this.isPicked(a.person.chat)) {
      this.arrivals.delete(a.person.chat);
      this.arrivals.set(a.person.chat, { person: a.person, message: a.message });
      this.readForPledge({ from: 'message', other: a.person, text: a.message.text, at: new Date(a.message.at), id: a.message.id });
    }
    this.calm();
  }

  /**
   * While a finger is held, a line is still coming in or is worked on, a draft waits (or is put away, to come back) or a send is
   * out, a new message waits; off the record too, since nothing would hear an answer.
   */
  private busy(but: Suggesting | null = null): boolean {
    return this.goingOn(but) || this.away.length > 0;
  }

  /** What keeps a new message waiting, but the drafts put away: a finger held, a line, a draft that waits, a send out, off the record. */
  private goingOn(but: Suggesting | null = null): boolean {
    // A line of the wearer's that is still coming in counts from its first word. Another voice's counts only once it has taken over,
    // or the talk around the wearer would keep every new message waiting. With `but`, the reply he suggests, still written or
    // waiting, does not count.
    const theirs = this.stretches.other.pending;
    const running = this.working().some((t) => t !== but?.turn);
    const draft = this.draft !== null && !(but !== null && but.id !== null && this.draft.id === but.id);
    return this.holding || this.holdTail !== null || this.stretches.self.pending !== null || (theirs !== null && this.tookOver.has(theirs))
      || running || draft || this.sending > 0 || this.offRecord || this.asking();
  }

  /**
   * Whether a new message of this chat takes the place of the reply he suggests for its last one: while that reply is still written,
   * or waits untouched (no send out, not just sent by voice), and nothing else of the wearer's is going on.
   */
  private replaces(chat: string): boolean {
    const s = this.suggestion;
    if (s === null || s.person.chat !== chat || this.sending > 0) return false;
    const voiced = this.sentByVoice !== null && this.sentByVoice.id === s.id && this.deps.now().getTime() - this.sentByVoice.at < SENDIT_HOLD_MS;
    if (s.id !== null && (this.draft?.id !== s.id || voiced)) return false;
    return !this.busy(s);
  }

  /** Whether the card that ended the last thing still stands; if so, the next new message is asked for once it has had its time. */
  private resting(): boolean {
    const left = this.restUntil - this.deps.now().getTime();
    if (left <= 0) return false;
    if (this.restTimer === null) this.restTimer = this.timer(() => { this.restTimer = null; this.calm(); }, left);
    return true;
  }

  /** How long the lens shows the card an event brings before a new message may take its place: the card's own life, or its time to read. */
  private standFor(e: ServerEvent): void {
    const ms = e.t === 'sent' ? LIFE_MS.sent
      : e.t === 'failed' ? LIFE_MS.failed
      : e.t === 'notfound' ? LIFE_MS.notfound
      : e.t === 'error' ? LIFE_MS.error
      : (e.t === 'dismiss' && e.why !== 'not_for_fidget') || e.t === 'lapsed' ? LIFE_MS.gone
      : e.t === 'answer' ? (e.quiet === true ? whisperMs(e.text) : readMs([e.text]))
      : e.t === 'incoming' ? readMs([e.message.text, e.gist ?? ''])
      : 0;
    // A new card stands in place of the last: a catch begins one with no time of its own yet.
    if (ms > 0) this.restUntil = this.deps.now().getTime() + ms;
    else if (e.t === 'catch' || e.t === 'wake') this.restUntil = 0;
  }

  /** Brings the new message that waits longest to the lens, with its gist, once nothing is going on. */
  private async nextArrival(): Promise<void> {
    if (this.closed) return;
    this.onDraft();
    this.wroteOnDraft();
    if (this.arriving) return;
    // A newer message in the chat of the reply he suggests comes first, before that reply's card has had its time: it replaces the
    // reply, which no longer answers what she wrote last.
    const s = this.suggestion;
    const newer = s !== null && this.replaces(s.person.chat) ? this.arrivals.get(s.person.chat) : undefined;
    if (newer === undefined && (this.busy() || this.resting())) return;
    let a = newer ?? this.arrivals.values().next().value;
    if (!a) return;
    this.arrivals.delete(a.person.chat);
    this.arriving = true;
    try {
      for (;;) {
        const chat = a.person.chat;
        const gist = a.gist !== undefined ? a.gist : await this.gistOf(a);
        if (this.closed || !this.isPicked(chat)) return;
        // A newer message of the same chat came while the gist was written: it comes in this one's place, with a gist of its own.
        const later = this.arrivals.get(chat);
        if (later !== undefined) {
          this.arrivals.delete(chat);
          a = later;
          continue;
        }
        const replacing = this.replaces(chat);
        if (!replacing && this.busy()) {
          // Something began while the gist was written: the message goes back to the front of the line.
          const rest = [...this.arrivals.values()];
          this.arrivals.clear();
          for (const r of [{ ...a, gist }, ...rest]) this.arrivals.set(r.person.chat, r);
          return;
        }
        // The old reply goes with no word: the new message's card takes its place on the lens, which stops any send window there.
        if (replacing) this.dropSuggestion(true);
        this.see(a.person);
        this.show('incoming', [a.message.text, gist ?? '']);
        this.came = { person: a.person, text: a.message.text, message: a.message };
        this.emit({ t: 'incoming', person: toPerson(a.person, 0), message: bubble(a.message), gist });
        if (this.deps.suggestOnArrival === true && this.suggests) this.suggestFor(a.person, a.message);
        break;
      }
    } finally {
      this.arriving = false;
    }
    this.calm();
  }

  /**
   * His reply to the new message just put on the lens, in a turn of its own, through the same path as a reply left to him: its
   * `replying`, `words` and `draft`, or nothing at all. It is one writer call, counted as every call is. It is kept as any draft
   * that waits, and only a tap or the wearer's own words send it.
   */
  private suggestFor(person: InboxPerson, message: InboxMessage): void {
    this.dropSuggestion(true);
    const turn = this.newTurn(false, null, 'self');
    const s: Suggesting = { turn, person, text: message.text, message, began: false, id: null };
    this.suggestion = s;
    this.talkBefore.set(turn, { talk: this.talk.recent(), lastSelf: this.talk.lastSelf(), all: this.talk.all() });
    this.running.add(turn);
    void turn.arrival(person, message).then((end) => {
      this.talkBefore.delete(turn);
      this.running.delete(turn);
      if (this.suggestion === s && (end.kind !== 'draft' || this.dead.has(turn))) this.suggestion = null;
      if (end.kind === 'draft' && this.suggestion === s && !this.dead.has(turn) && !this.closed) s.id = end.id;
      this.ended(turn, end);
    }, () => {
      this.running.delete(turn);
      if (this.suggestion === s) this.suggestion = null;
      this.calm();
    });
  }

  /**
   * The suggestion for the new message goes: while it is written, when a held or typed line of the wearer's begins before its
   * first word (or always, with `all`); with `all`, its draft too while it waits. Nothing is said of it: the lens put it away, or
   * never had it.
   */
  private dropSuggestion(all: boolean): void {
    const s = this.suggestion;
    if (!s) return;
    if (s.id === null) {
      if (s.began && !all) return;
      this.kill(s.turn);
      this.running.delete(s.turn);
      this.suggestion = null;
      return;
    }
    if (!all) return;
    if (this.draft?.id === s.id) this.forgetDraft();
    this.suggestion = null;
  }

  /**
   * A press while the reply he suggests is still written: it goes, begun or not, since the press's card covers the new message on
   * the lens and his words to come answer it. What of it already reached the lens is closed (a press over the reply look leaves her
   * message's card; one over its looking line has put the press's own card up, which the close leaves be).
   */
  private pressedOver(): void {
    const s = this.suggestion;
    if (!s || s.id !== null) return;
    const shown = s.began;
    this.dropSuggestion(true);
    if (shown) this.emit({ t: 'dismiss', why: 'not_for_fidget' });
  }

  /** What a long message wants, in one line; null for a short one, or when it cannot be written. */
  private async gistOf(a: Arrival): Promise<string | null> {
    const text = a.message.text.replace(/\s+/g, ' ').trim();
    if (Array.from(text).length <= GIST_OVER || !this.turnDeps) return null;
    const job = { kind: 'gist', who: a.person.name, network: a.person.network, text: Array.from(text).slice(0, GIST_READ_MAX).join('') } as const;
    const result = await this.turnDeps.writer.write(job, () => {}, this.life.signal);
    return result.ok ? result.text : null;
  }

  // ---- the lens ----

  private see(person: InboxPerson): void {
    this.lens = { person, at: this.deps.now().getTime() };
  }

  private show(kind: 'answer' | 'whisper' | 'incoming', texts: string[]): void {
    const ms = kind === 'whisper' ? whisperMs(texts[0] ?? '') : readMs(texts);
    this.shown = { kind, at: this.deps.now().getTime(), ms: ms + LENS_SLACK_MS, texts };
  }

  /** What is on the lens: a draft while one waits, else an answer (a whisper is one) or a message that came in while it stays, else nothing. */
  private shows(): Shows {
    if (this.draft) return 'draft';
    const s = this.shown;
    if (!s || this.deps.now().getTime() - s.at > s.ms) return 'nothing';
    return s.kind === 'whisper' ? 'answer' : s.kind;
  }

  /** Whether the new message's card is still up, within its time on the lens. */
  private cardUp(): boolean {
    const s = this.shown;
    return s !== null && s.kind === 'incoming' && this.deps.now().getTime() - s.at <= s.ms;
  }

  private lensPerson(): InboxPerson | null {
    if (!this.lens || this.deps.now().getTime() - this.lens.at > LENS_LIFE_MS) return null;
    return this.lens.person;
  }

  // ---- limits ----

  private countedFetch(): typeof fetch {
    const inner = this.deps.fetch;
    return ((input: RequestInfo | URL, init?: RequestInit) => {
      this.calls += 1;
      return inner(input, init);
    }) as typeof fetch;
  }

  /**
   * The writer's client, counted: each request is an outbound call. Past streamsMax, on the sample inbox, the request is not
   * sent and the session ends; on the wearer's own key, where each new message from a picked chat starts requests of its own,
   * the session has had its time instead: it asks to be renewed once nothing is going on, and its requests go on until then.
   * On the sample inbox, what each request spent is told to the meter once it is over, never waited for, also when the socket
   * closed while it ran: past its caps, the session stops. A server that keeps its usage is told of every request sent, in either
   * mode, with the speed it went at and the tokens it reported.
   */
  private countedAnthropic(): AnthropicLike {
    const inner = this.deps.anthropic;
    let streams = 0;   // the requests started, hedges included; one writer per session
    return {
      beta: {
        messages: {
          stream: (params, options) => {
            if (this.atRest()) return restingStream();
            this.calls += 1;
            streams += 1;
            if (streams > (this.deps.streamsMax ?? Infinity)) {
              if (this.mode === 'sample') {
                this.stop();
                return unsent();
              }
              this.aged = true;
            }
            const speed = speedOf(params);
            return counted(watchRefusal(inner.beta.messages.stream(params, options), () => this.refused()), (tokens, use) => {
              this.used((usage) => usage.writer(speed, use));
              const allowed = this.deps.claudeAllowed;
              if (this.mode !== 'sample' || !allowed || tokens <= 0) return;
              this.calls += 1;                         // asking the meter is an outbound call too
              allowed(tokens).then((ok) => { if (!ok) this.stop(); }, () => {});
            });
          },
        },
      },
    };
  }

  /**
   * Something has ended: the words offered after a send, then a draft put away, then a new message that waits, may come now, and
   * the session may ask to be renewed.
   */
  private calm(): void {
    this.offerNext();
    this.bringBack();
    void this.nextArrival();
    this.maybeRenew();
  }

  /**
   * Asks for a new session once the budget is used, or the session has lived its time, and nothing is going on: not while a
   * finger is held or the line of a hold is still coming (the next session would not know it was held), nor while a reply to
   * a send is still owed on the sample inbox.
   */
  private maybeRenew(): void {
    if (this.renewed || this.closed || (this.calls < this.deps.callBudget && !this.aged)) return;
    if (this.holding || this.holdTail !== null) return;
    if (this.running.size > 0 || this.stretches.self.pending || this.stretches.other.pending || this.draft || this.away.length > 0 || this.sending > 0 || this.arriving || this.arrivals.size > 0) return;
    if (this.inbox?.owes?.()) return;
    this.renewed = true;
    const carry = this.handover();
    this.emit(carry === null ? { t: 'renew' } : { t: 'renew', carry });
  }

  /** The judge's fetch: not sent while the session rests (it answers as a refusal would), and a refusal starts the rest. */
  private judgeFetch(inner: typeof fetch): typeof fetch {
    return (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (this.atRest()) return new Response(null, { status: 402 });
      const res = await inner(input, init);
      if (refusedStatus(res.status)) this.refused();
      return res;
    }) as typeof fetch;
  }

  private atRest(): boolean {
    return this.refusedAt !== null && this.deps.now().getTime() < this.refusedAt + REST_MS;
  }

  /** A provider refused the key or the balance: the session rests from now, and the lens is told when the rest begins. */
  private refused(): void {
    const was = this.atRest();
    this.refusedAt = this.deps.now().getTime();
    if (!was) this.emit({ t: 'error', kind: 'resting' });
  }

  private tokens(t: number): void {
    this.calls += 1;                                   // asking the meter is an outbound call too
    this.deps.jevAllowed(t).then((ok) => { if (!ok) this.stop(); }, () => {});
  }

  /** Tells a server that keeps its usage what was used: one more outbound call, never waited for. Nothing on any other server. */
  private used(tell: (usage: UsageSink) => void): void {
    const usage = this.deps.usage;
    if (!usage) return;
    this.calls += 1;
    try { tell(usage); } catch { /* a meter that cannot be told costs the session nothing */ }
  }

  /** The sample inbox's daily caps: no more lines in this session. */
  private stop(): void {
    if (this.stopped || this.closed) return;
    this.stopped = true;
    this.life.abort();
    this.live?.close();   // live-answers
    this.arrivals.clear();
    this.closeEars();
    this.clearWaits();
    this.cancelAll();
    this.forgetDraft();
    this.forgetAway();
    this.emit({ t: 'error', kind: 'off' });
  }

  // ---- helpers ----

  private cancelAll(): void {
    this.forgetName();
    for (const stretch of Object.values(this.stretches)) {
      if (stretch.pending) this.kill(stretch.pending);
      stretch.pending = null;
    }
    for (const t of this.running) this.kill(t);
    this.running.clear();
  }

  private kill(turn: Turn): void {
    this.dead.add(turn);
    if (this.question !== null && this.question.turn === turn) this.question.answer(false);
    turn.cancel();
  }

  private timer(fn: () => void, ms: number): unknown {
    const h: unknown = this.deps.setTimer(() => { this.timers.delete(h); fn(); }, ms);
    this.timers.add(h);
    return h;
  }

  private untimer(h: unknown): void {
    this.deps.clearTimer(h);
    this.timers.delete(h);
  }

  private isPending(turn: Turn): boolean {
    return this.stretches.self.pending === turn || this.stretches.other.pending === turn;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => { this.timer(resolve, ms); });
  }

  private emit(e: ServerEvent): void {
    if (this.closed) return;
    // While the session rests, a line that fails is told it rests (once in a row), and hearing that fails says nothing more.
    if (e.t === 'error' && this.atRest()) {
      if (e.kind === 'speech') return;
      if (e.kind === 'engine') e = { t: 'error', kind: 'resting' };
      if (e.kind === 'resting' && this.lastOut?.t === 'error' && this.lastOut.kind === 'resting') return;
    }
    this.lastOut = e;
    if (e.t === 'draft') this.lastDraft = e;
    this.standFor(e);
    this.deps.emit(e);
  }
}

function cheslyKind(err: InboxError): 'chesly_key' | 'chesly_plan' | 'chesly_down' {
  return err.kind === 'key' || err.kind === 'scope' ? 'chesly_key' : err.kind === 'plan' ? 'chesly_plan' : 'chesly_down';
}
