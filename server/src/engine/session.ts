// One glasses session: reads the client's messages, runs one turn at a time, holds the draft
// that waits, and sends it only when the client says `send`.

import { LIFE_MS, PROTOCOL_VERSION, parseClientMessage, readMs, type ClientMessage, type ServerEvent } from '@fidget/shared';
import { createCheslyInbox } from '../inbox/chesly';
import { createSampleInbox } from '../inbox/sample';
import { InboxError, type Arrival, type Delivery, type Inbox, type InboxPerson } from '../inbox/types';
import { createJev } from '../jev/client';
import { onlyName } from '../jev/questions';
import { keyterms, openScribe, type Connect, type Stt, type SttOptions } from '../stt/scribe';
import { createWriter, type AnthropicLike } from '../writer/claude';
import { restAfter } from './stretch';
import { Turn, bubble, toPerson, type TurnDeps, type TurnEnd } from './turn';

export interface SessionDeps {
  anthropic: AnthropicLike; jevKey: string; fetch: typeof fetch;
  emit: (e: ServerEvent) => void; now: () => Date;
  setTimer: (fn: () => void, ms: number) => unknown; clearTimer: (h: unknown) => void;
  newId: () => string;
  sampleOff: boolean; callBudget: number; hedgeMs: number;
  jevAllowed: (tokens: number) => Promise<boolean>;       // the sample inbox's daily Jev cap; true in account mode
  connect: Connect; sttKey: string; stt: Omit<SttOptions, 'key' | 'keyterms'>;
  /** A test seam: builds the inbox instead of the sample or Chesly one. `fetch` is the session's counted fetch. */
  makeInbox?: (hello: { mode: 'sample' | 'account'; cheslyKey?: string; arrived?: true }, counted: typeof fetch) => Inbox;
  /** Whether a question is caught while the wearer keeps talking (true when left out). */
  earlyCatch?: boolean;
  /** Whether each judged line's score for his name goes out as a `judged` event, for the bench (false when left out). */
  scores?: boolean;
}

export const DRAFT_LIFE_MS = 60_000;
export const LENS_LIFE_MS = 30_000;
const POLL_MS = 500;
const POLL_FOR_MS = 5_000;
const STT_IDLE_MS = 60_000;         // speech to text closes after a minute without audio
const HOLD_TAIL_MS = 5_000;         // a committed line this soon after a hold ends still counts as held
const STT_BUFFER_MAX = 200;         // frames kept while the socket opens (a few seconds of audio)
const STT_WORKED_MS = 3_000;        // a socket open this long had worked, even if no line came
const STT_WAIT_FIRST_MS = 2_000;    // the wait after a failed open: 2 s, then 4, 8, 16, and 30 from then on
const STT_WAIT_MAX_MS = 30_000;
const CHATS_SHOWN = 8;              // the recent direct chats the phone page can pick from
const SAMPLE_PICKED = ['s_mia', 's_anna'];
const GIST_OVER = 90;               // a new message longer than this, in characters, gets a gist
const GIST_READ_MAX = 2_000;        // the most of one message the gist is written from
const CUTS_MAX = 3;                 // questions caught early in one stretch of speech, at most

interface Waiting { id: string; person: InboxPerson; text: string; at: number; timer: unknown }
interface Arriving extends Arrival { gist?: string | null }   // gist: written, or null; left out until it is

function settled(d: Delivery): boolean {
  return d.status === 'sent' || d.status === 'delivered';
}

export class Session {
  private inbox: Inbox | null = null;
  private turnDeps: Omit<TurnDeps, 'emit'> | null = null;
  private opening = false;
  private mode: 'sample' | 'account' = 'sample';
  private listen: 'always' | 'hold' = 'always';
  private holding = false;
  private offRecord = false;
  private stopped = false;             // the sample inbox's daily cap was reached
  private closed = false;
  private renewed = false;
  private calls = 0;

  private pending: Turn | null = null;          // a spoken line still coming in
  private readonly running = new Set<Turn>();   // lines that have ended, being judged or worked on
  private last: Turn | null = null;             // the last turn that took over, for `other`
  private readonly dead = new WeakSet<Turn>();
  private readonly tookOver = new WeakSet<Turn>();
  private draft: Waiting | null = null;
  private sending = 0;
  private lens: { person: InboxPerson; at: number } | null = null;
  private readonly timers = new Set<unknown>();
  private cut: { taken: string[]; question: string; turn: Turn } | null = null;   // words of this stretch a question caught early took
  private cuts = 0;                                                                // questions caught early in this stretch

  // new messages that come to the lens
  private picked: string[] | 'all' = [];
  private readonly life = new AbortController();     // the watch of the inbox, and a gist being written, end with it
  private readonly arrivals = new Map<string, Arriving>();   // the newest new message of each chat, waiting its turn
  private arriving = false;                          // a new message is being made ready for the lens
  private restUntil = 0;                             // the card that ended the last thing stands until then: no new message before
  private restTimer: unknown = null;

  // speech to text
  private stt: Stt | null = null;
  private sttOpening: Uint8Array[] | null = null;   // frames that came while the socket opens
  private sttCommit = false;                         // a hold ended while the socket opens
  private sttGen = 0;                                // bumps on every close, so a late open is thrown away
  private sttIdle: unknown = null;
  private holdTail: unknown = null;                  // the hold just ended; its committed line is still coming
  private holdFinal = false;                         // a whole line was heard during the current hold
  private sttWorked = false;                         // this socket delivered a line
  private sttOpenedAt: number | null = null;
  private sttWait = STT_WAIT_FIRST_MS;               // the wait after the next failed open
  private sttWaitUntil = 0;                          // no new open before this time

  constructor(private readonly deps: SessionDeps) {}

  async onText(raw: string): Promise<void> {
    if (this.closed) return;
    const m = parseClientMessage(raw);
    if (!m) return;
    if (m.t === 'hello') return this.hello(m);
    if (!this.inbox || this.stopped) return;
    switch (m.t) {
      case 'say':
        if (m.heard && this.offRecord) return;
        return this.line(m.text, !m.heard);
      case 'hold':
        return this.hold(m.on);
      case 'send':
        return this.send(m.draft);
      case 'drop':
        this.cancelAll();
        this.forgetDraft();
        this.emit({ t: 'dismiss', why: 'dropped' });
        this.calm();
        return;
      case 'other':
        return this.other();
      case 'record':
        this.setOffRecord(m.off);
        return;
      case 'listen':
        this.listen = m.mode;
        this.emit({ t: 'ready', v: PROTOCOL_VERSION, mode: this.mode, listen: this.listen });
        return;
      case 'now':
        return this.now();
      case 'keep':
        // The card is up for longer: whoever it is about stays on the lens for a spoken answer.
        if (this.lens) this.lens.at = this.deps.now().getTime();
        return;
      case 'people':
        this.picked = m.picked;
        for (const chat of [...this.arrivals.keys()]) if (!this.isPicked(chat)) this.arrivals.delete(chat);
        return this.chats();
    }
  }

  /** Audio from the glasses: the first frame opens speech to text, the rest stream into it. */
  onAudio(pcm: Uint8Array): void {
    if (this.closed || !this.turnDeps || this.stopped || this.offRecord) return;
    if (this.listen === 'hold' && !this.holding) return;
    this.restartIdle();
    if (this.stt) {
      this.stt.audio(pcm);
    } else if (this.sttOpening) {
      if (this.sttOpening.length < STT_BUFFER_MAX) this.sttOpening.push(pcm);
    } else if (this.deps.now().getTime() >= this.sttWaitUntil) {
      this.openStt(pcm);
    }                                                 // else: waiting after a failed open, the frame is dropped
  }

  close(): void {
    if (this.closed) return;
    this.life.abort();
    this.arrivals.clear();
    this.closeStt();
    this.clearSttWait();
    this.cancelAll();
    this.forgetDraft();
    for (const h of this.timers) this.deps.clearTimer(h);
    this.timers.clear();
    this.closed = true;
  }

  /** Speech to text calls this with the words so far, and with the whole line once it ends. */
  async heard(text: string, final: boolean): Promise<void> {
    if (this.closed || !this.inbox || this.stopped || this.offRecord) return;
    const held = this.holding || this.holdTail !== null;
    if (final) this.endHoldTail();
    if (final && this.holding) this.holdFinal = true;
    const said = this.uncut(text);
    if (final) this.endStretch();
    if (said === null) {                               // only words a question caught early took
      if (final && this.pending) this.kill(this.pending);
      if (final) this.pending = null;
      this.calm();
      return;
    }
    if (!final) {
      if (!this.pending) this.pending = this.newTurn(held, said.after);
      this.pending.partial(said.text);
      return;
    }
    const turn = this.pending ?? this.newTurn(held, said.after);
    this.pending = null;
    return this.line(said.text, held, turn);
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
      const fetch = this.countedFetch();
      const arrived = m.arrived === true;   // a new socket of the same lens: the sample's first new message has come already
      const inbox = this.deps.makeInbox
        ? this.deps.makeInbox({ mode: m.mode, ...(m.cheslyKey ? { cheslyKey: m.cheslyKey } : {}), ...(arrived ? { arrived } : {}) }, fetch)
        : m.mode === 'sample' ? createSampleInbox(this.deps.now, { arrived }) : createCheslyInbox({ key: m.cheslyKey ?? '', fetch });
      const names = await inbox.names();
      if (this.closed) return;
      const sample = m.mode === 'sample';
      const jev = createJev({ key: this.deps.jevKey, fetch, ...(sample ? { onTokens: (t: number) => this.tokens(t) } : {}) });
      const writer = createWriter({ client: this.countedAnthropic(), zone: m.zone, hedgeMs: this.deps.hedgeMs });
      this.turnDeps = { inbox, jev, writer, now: this.deps.now, zone: m.zone, names, newId: this.deps.newId };
      this.inbox = inbox;
      this.mode = m.mode;
      this.listen = m.listen;
      this.picked = m.picked ?? (sample ? SAMPLE_PICKED : []);
      this.emit({ t: 'ready', v: PROTOCOL_VERSION, mode: this.mode, listen: this.listen });
    } catch (err) {
      this.emit({ t: 'error', kind: err instanceof InboxError ? cheslyKind(err) : 'chesly_down' });
      return;
    } finally {
      this.opening = false;
    }
    this.watch(this.inbox);
    await this.chats();
  }

  // ---- lines ----

  /** A turn takes over at its first event: the other turns stop and the waiting draft goes, before the event is out. */
  private newTurn(held: boolean, after: string | null = null): Turn {
    const early = !held && this.deps.earlyCatch !== false && this.cuts < CUTS_MAX;
    const turn: Turn = new Turn({
      ...this.turnDeps!,
      emit: (e) => {
        if (!this.tookOver.has(turn)) this.takeOver(turn);
        this.emit(e);
      },
      // A score is no event of the turn's own: it takes nothing over.
      ...(this.deps.scores ? { judged: (named: number | null) => this.emit({ t: 'judged', named }) } : {}),
    }, { held, lens: this.lensPerson(), after, cut: early ? (words, question) => this.cutAt(turn, words, question) : null });
    return turn;
  }

  /** A question caught while the wearer keeps talking: its words are a line of their own, and the words after them the next line. */
  private cutAt(turn: Turn, words: string[], question: string): void {
    if (turn !== this.pending || this.closed) return;
    this.pending = null;
    this.cuts += 1;
    this.cut = { taken: [...(this.cut?.taken ?? []), ...words], question, turn };
    this.line(question, false, turn).catch(() => {});
  }

  /** The words heard, less those a question caught early in the same stretch took; null when nothing is left. */
  private uncut(text: string): { text: string; after: string | null } | null {
    const cut = this.cut;
    if (!cut) return { text, after: null };
    const rest = restAfter(text, cut.taken);
    if (rest !== null && !cut.turn.declined) return rest === '' ? null : { text: rest, after: cut.question };
    // Speech to text changed the words the question took, or they were no question: the stretch is one line again.
    if (cut.turn.declined) this.cuts = CUTS_MAX;
    else this.kill(cut.turn);
    this.cut = null;
    if (this.pending) this.kill(this.pending);
    this.pending = null;
    return { text, after: null };
  }

  private endStretch(): void {
    this.cut = null;
    this.cuts = 0;
  }

  private takeOver(turn: Turn): void {
    this.tookOver.add(turn);
    if (this.pending && this.pending !== turn) {
      this.kill(this.pending);
      this.pending = null;
    }
    for (const t of this.running) {
      if (t === turn) continue;
      this.kill(t);
      this.running.delete(t);
    }
    this.forgetDraft();
    this.last = turn;
  }

  /** A line that has ended. It changes nothing until its turn takes over, so a line not for Fidget leaves everything be. */
  private async line(text: string, held: boolean, started: Turn | null = null): Promise<void> {
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    if (words === 0 || (words < 2 && !held && !onlyName(text))) {
      if (started) this.kill(started);
      this.calm();
      return;
    }
    const turn = started ?? this.newTurn(held);
    this.running.add(turn);
    const end = await turn.final(text);
    this.running.delete(turn);
    this.ended(turn, end);
  }

  /** A tap on a dark lens asks who is waiting. Nothing is heard, so it answers off the record too, and takes over as a line does. */
  private async now(): Promise<void> {
    const turn = this.newTurn(true);
    this.running.add(turn);
    const end = await turn.now();
    this.running.delete(turn);
    this.ended(turn, end);
  }

  private async other(): Promise<void> {
    const turn = this.last;
    if (!turn || this.running.has(turn) || turn === this.pending || this.dead.has(turn)) return;
    const stash = this.draft;
    if (stash) this.deps.clearTimer(stash.timer);
    this.draft = null;
    this.running.add(turn);
    const end = await turn.other();
    this.running.delete(turn);
    if (stash && end.kind === 'draft' && end.id === stash.id) {
      if (!this.dead.has(turn)) this.keepDraft(stash.id, stash.person, stash.text, stash.at);
      this.calm();
      return;
    }
    this.ended(turn, end);
  }

  private ended(turn: Turn, end: TurnEnd): void {
    if (this.dead.has(turn) || this.closed) return;
    switch (end.kind) {
      case 'draft':
        this.keepDraft(end.id, end.person, end.text, this.deps.now().getTime());
        this.see(end.person);
        break;
      case 'answer':
        if (end.person) this.see(end.person);
        break;
      case 'command':
        // A command takes over too: the other turns stop and the draft goes.
        if (!this.tookOver.has(turn)) this.takeOver(turn);
        if (end.command === 'scratch') {
          this.emit({ t: 'dismiss', why: 'scratched' });
        } else {
          this.cancelAll();
          this.setOffRecord(true);
        }
        break;
      case 'nothing':
        break;
    }
    this.calm();
  }

  private setOffRecord(off: boolean): void {
    this.offRecord = off;
    if (off) this.closeStt();
    this.clearSttWait();
    if (off && this.pending) {
      this.kill(this.pending);
      this.pending = null;
    }
    this.emit({ t: 'offrecord', off });
    this.calm();
  }

  // ---- speech to text ----

  private hold(on: boolean): void {
    const was = this.holding;
    this.holding = on;
    if (on) {
      this.endHoldTail();
      if (!was) this.holdFinal = false;
      return;
    }
    if (!was) return;
    // The line said during the hold ends with it: ask for its text now, and treat it as held when it comes.
    // When the hold's line was already heard whole and nothing more is coming in, the next line is not held.
    this.endHoldTail();
    if (this.pending || !this.holdFinal) this.holdTail = this.timer(() => { this.holdTail = null; this.calm(); }, HOLD_TAIL_MS);
    else this.calm();
    if (this.stt) this.stt.commit();
    else if (this.sttOpening) this.sttCommit = true;
  }

  private endHoldTail(): void {
    if (this.holdTail === null) return;
    this.deps.clearTimer(this.holdTail);
    this.timers.delete(this.holdTail);
    this.holdTail = null;
  }

  private openStt(first: Uint8Array): void {
    const gen = this.sttGen;
    this.sttOpening = [first];
    this.sttCommit = false;
    this.sttWorked = false;
    this.sttOpenedAt = null;
    this.calls += 1;                                   // the speech-to-text connect is an outbound call too
    const hear = (text: string, final: boolean) => {
      if (gen !== this.sttGen) return;
      this.sttWorked = true;
      this.sttWait = STT_WAIT_FIRST_MS;
      this.heard(text, final).catch(() => {});
    };
    openScribe(
      { ...this.deps.stt, key: this.deps.sttKey, keyterms: keyterms(this.turnDeps?.names ?? []) },
      this.deps.connect,
      {
        partial: (text) => hear(text, false),
        final: (text) => hear(text, true),
        error: () => {
          if (gen !== this.sttGen) return;
          const opened = this.sttOpenedAt;
          const worked = this.sttWorked || (opened !== null && this.deps.now().getTime() - opened >= STT_WORKED_MS);
          this.closeStt();
          // A socket that had worked and then closes is routine (the service closes one in a long silence):
          // the next frame opens a new one at once. Only a failed open is an error, and waits.
          if (worked) this.sttWait = STT_WAIT_FIRST_MS;
          else this.failedOpen();
        },
      },
    ).then(
      (stt) => {
        if (gen !== this.sttGen) { stt.close(); return; }
        const frames = this.sttOpening ?? [];
        const commit = this.sttCommit;
        this.sttOpening = null;
        this.sttCommit = false;
        this.sttOpenedAt = this.deps.now().getTime();
        this.stt = stt;
        for (const pcm of frames) stt.audio(pcm);
        if (commit) stt.commit();
      },
      () => {
        if (gen !== this.sttGen) return;
        this.closeStt();
        this.failedOpen();
      },
    );
  }

  /** One error per failed open, then a wait before the next open: 2 s, 4, 8, 16, then 30. */
  private failedOpen(): void {
    this.emit({ t: 'error', kind: 'speech' });
    this.sttWaitUntil = this.deps.now().getTime() + this.sttWait;
    this.sttWait = Math.min(this.sttWait * 2, STT_WAIT_MAX_MS);
  }

  private clearSttWait(): void {
    this.sttWaitUntil = 0;
    this.sttWait = STT_WAIT_FIRST_MS;
  }

  /** Closes speech to text, or drops it while it opens. The next audio frame opens it again. A line still coming in never ends now, so it goes. */
  private closeStt(): void {
    this.endStretch();
    if (this.pending) {
      this.kill(this.pending);
      this.pending = null;
      this.calm();
    }
    this.sttGen += 1;
    this.sttOpening = null;
    this.sttCommit = false;
    if (this.sttIdle !== null) {
      this.deps.clearTimer(this.sttIdle);
      this.timers.delete(this.sttIdle);
      this.sttIdle = null;
    }
    const stt = this.stt;
    this.stt = null;
    stt?.close();
  }

  private restartIdle(): void {
    if (this.sttIdle !== null) {
      this.deps.clearTimer(this.sttIdle);
      this.timers.delete(this.sttIdle);
    }
    this.sttIdle = this.timer(() => { this.sttIdle = null; this.closeStt(); }, STT_IDLE_MS);
  }

  // ---- the draft and the send ----

  private keepDraft(id: string, person: InboxPerson, text: string, at: number): void {
    this.forgetDraft();
    const left = Math.max(0, at + DRAFT_LIFE_MS - this.deps.now().getTime());
    const timer = this.timer(() => {
      if (this.draft?.id !== id) return;
      this.draft = null;
      this.calm();
    }, left);
    this.draft = { id, person, text, at, timer };
  }

  private forgetDraft(): void {
    if (!this.draft) return;
    this.deps.clearTimer(this.draft.timer);
    this.timers.delete(this.draft.timer);
    this.draft = null;
  }

  private async send(id: string): Promise<void> {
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
      this.see(d.person);
      this.emit({ t: 'sent', id: d.id, at: this.deps.now().toISOString(), sample: inbox.sample });
    } else {
      this.emit({ t: 'failed', id: d.id, certain: status.status === 'failed' ? status.certain : false });
    }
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

  /** A new message from someone picked waits its turn: only the newest of each chat is kept. */
  private arrive(a: Arrival): void {
    if (this.closed || this.stopped || a.message.mine || !this.isPicked(a.person.chat)) return;
    this.arrivals.delete(a.person.chat);
    this.arrivals.set(a.person.chat, { person: a.person, message: a.message });
    this.calm();
  }

  /**
   * While a finger is held, a line is still coming in or is worked on, a draft waits or a send is out, a new message
   * waits; off the record too, since nothing would hear an answer.
   */
  private busy(): boolean {
    return this.holding || this.holdTail !== null || this.pending !== null || this.running.size > 0 || this.draft !== null
      || this.sending > 0 || this.offRecord;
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
      : e.t === 'dismiss' && e.why !== 'not_for_fidget' ? LIFE_MS.gone
      : e.t === 'answer' ? readMs([e.text])
      : e.t === 'incoming' ? readMs([e.message.text, e.gist ?? ''])
      : 0;
    // A new card stands in place of the last: a catch begins one with no time of its own yet.
    if (ms > 0) this.restUntil = this.deps.now().getTime() + ms;
    else if (e.t === 'catch' || e.t === 'wake') this.restUntil = 0;
  }

  /** Brings the new message that waits longest to the lens, with its gist, once nothing is going on. */
  private async nextArrival(): Promise<void> {
    if (this.arriving || this.closed || this.busy() || this.resting()) return;
    const a = this.arrivals.values().next().value;
    if (!a) return;
    const chat = a.person.chat;
    this.arrivals.delete(chat);
    this.arriving = true;
    try {
      const gist = a.gist !== undefined ? a.gist : await this.gistOf(a);
      if (this.closed || !this.isPicked(chat)) return;
      if (this.busy()) {
        // Something began while the gist was written: the message goes back to the front of the line, unless a newer one came.
        if (!this.arrivals.has(chat)) {
          const rest = [...this.arrivals.values()];
          this.arrivals.clear();
          for (const r of [{ ...a, gist }, ...rest]) this.arrivals.set(r.person.chat, r);
        }
        return;
      }
      this.see(a.person);
      this.emit({ t: 'incoming', person: toPerson(a.person, 0), message: bubble(a.message), gist });
    } finally {
      this.arriving = false;
    }
    this.calm();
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

  private countedAnthropic(): AnthropicLike {
    const inner = this.deps.anthropic;
    return {
      beta: {
        messages: {
          stream: (params, options) => {
            this.calls += 1;
            return inner.beta.messages.stream(params, options);
          },
        },
      },
    };
  }

  /** Something has ended: a new message that waits may come now, and the session may ask to be renewed. */
  private calm(): void {
    void this.nextArrival();
    this.maybeRenew();
  }

  private maybeRenew(): void {
    if (this.renewed || this.closed || this.calls < this.deps.callBudget) return;
    if (this.running.size > 0 || this.pending || this.draft || this.sending > 0 || this.arriving || this.arrivals.size > 0) return;
    this.renewed = true;
    this.emit({ t: 'renew' });
  }

  private tokens(t: number): void {
    this.calls += 1;                                   // asking the meter is an outbound call too
    this.deps.jevAllowed(t).then((ok) => { if (!ok) this.stop(); }, () => {});
  }

  /** The sample inbox's daily cap: no more lines in this session. */
  private stop(): void {
    if (this.stopped || this.closed) return;
    this.stopped = true;
    this.life.abort();
    this.arrivals.clear();
    this.closeStt();
    this.clearSttWait();
    this.cancelAll();
    this.forgetDraft();
    this.emit({ t: 'error', kind: 'off' });
  }

  // ---- helpers ----

  private cancelAll(): void {
    if (this.pending) this.kill(this.pending);
    this.pending = null;
    for (const t of this.running) this.kill(t);
    this.running.clear();
  }

  private kill(turn: Turn): void {
    this.dead.add(turn);
    turn.cancel();
  }

  private timer(fn: () => void, ms: number): unknown {
    const h: unknown = this.deps.setTimer(() => { this.timers.delete(h); fn(); }, ms);
    this.timers.add(h);
    return h;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => { this.timer(resolve, ms); });
  }

  private emit(e: ServerEvent): void {
    if (this.closed) return;
    this.standFor(e);
    this.deps.emit(e);
  }
}

function cheslyKind(err: InboxError): 'chesly_key' | 'chesly_plan' | 'chesly_down' {
  return err.kind === 'key' || err.kind === 'scope' ? 'chesly_key' : err.kind === 'plan' ? 'chesly_plan' : 'chesly_down';
}
