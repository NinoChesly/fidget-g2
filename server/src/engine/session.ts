// One glasses session: reads the client's messages, runs one turn at a time, holds the draft
// that waits, and sends it only when the client says `send`.

import { PROTOCOL_VERSION, parseClientMessage, type ServerEvent } from '@fidget/shared';
import { createCheslyInbox } from '../inbox/chesly';
import { createSampleInbox } from '../inbox/sample';
import { InboxError, type Delivery, type Inbox, type InboxPerson } from '../inbox/types';
import { createJev } from '../jev/client';
import { keyterms, openScribe, type Connect, type Stt, type SttOptions } from '../stt/scribe';
import { createWriter, type AnthropicLike } from '../writer/claude';
import { Turn, type TurnDeps, type TurnEnd } from './turn';

export interface SessionDeps {
  anthropic: AnthropicLike; jevKey: string; fetch: typeof fetch;
  emit: (e: ServerEvent) => void; now: () => Date;
  setTimer: (fn: () => void, ms: number) => unknown; clearTimer: (h: unknown) => void;
  newId: () => string;
  sampleOff: boolean; callBudget: number; hedgeMs: number;
  jevAllowed: (tokens: number) => Promise<boolean>;       // the sample inbox's daily Jev cap; true in account mode
  connect: Connect; sttKey: string; stt: Omit<SttOptions, 'key' | 'keyterms'>;
  /** A test seam: builds the inbox instead of the sample or Chesly one. `fetch` is the session's counted fetch. */
  makeInbox?: (hello: { mode: 'sample' | 'account'; cheslyKey?: string }, counted: typeof fetch) => Inbox;
}

export const DRAFT_LIFE_MS = 60_000;
export const LENS_LIFE_MS = 30_000;
const POLL_MS = 500;
const POLL_FOR_MS = 5_000;
const STT_IDLE_MS = 60_000;         // speech to text closes after a minute without audio
const HOLD_TAIL_MS = 5_000;         // a committed line this soon after a hold ends still counts as held
const STT_BUFFER_MAX = 200;         // frames kept while the socket opens (a few seconds of audio)

interface Waiting { id: string; person: InboxPerson; text: string; at: number; timer: unknown }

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

  private pending: Turn | null = null;   // a spoken line still coming in
  private running: Turn | null = null;   // a line that has ended, being worked on
  private last: Turn | null = null;      // the latest line, for `other`
  private readonly dead = new WeakSet<Turn>();
  private draft: Waiting | null = null;
  private sending = 0;
  private lens: { person: InboxPerson; at: number } | null = null;
  private readonly timers = new Set<unknown>();

  // speech to text
  private stt: Stt | null = null;
  private sttOpening: Uint8Array[] | null = null;   // frames that came while the socket opens
  private sttCommit = false;                         // a hold ended while the socket opens
  private sttGen = 0;                                // bumps on every close, so a late open is thrown away
  private sttIdle: unknown = null;
  private holdTail: unknown = null;                  // the hold just ended; its committed line is still coming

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
        this.maybeRenew();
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
    } else {
      this.openStt(pcm);
    }
  }

  close(): void {
    if (this.closed) return;
    this.closeStt();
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
    if (!final) {
      if (!this.pending) this.pending = this.newTurn(held);
      this.pending.partial(text);
      return;
    }
    const turn = this.pending;
    this.pending = null;
    return this.line(text, held, turn);
  }

  // ---- hello ----

  private async hello(m: { mode: 'sample' | 'account'; cheslyKey?: string; listen: 'always' | 'hold'; zone: string }): Promise<void> {
    if (this.inbox || this.opening || this.stopped) return;
    if (m.mode === 'sample' && this.deps.sampleOff) {
      this.stopped = true;
      this.emit({ t: 'error', kind: 'off' });
      return;
    }
    this.opening = true;
    try {
      const fetch = this.countedFetch();
      const inbox = this.deps.makeInbox
        ? this.deps.makeInbox({ mode: m.mode, ...(m.cheslyKey ? { cheslyKey: m.cheslyKey } : {}) }, fetch)
        : m.mode === 'sample' ? createSampleInbox(this.deps.now) : createCheslyInbox({ key: m.cheslyKey ?? '', fetch });
      const names = await inbox.names();
      if (this.closed) return;
      const sample = m.mode === 'sample';
      const jev = createJev({ key: this.deps.jevKey, fetch, ...(sample ? { onTokens: (t: number) => this.tokens(t) } : {}) });
      const writer = createWriter({ client: this.countedAnthropic(), zone: m.zone, hedgeMs: this.deps.hedgeMs });
      this.turnDeps = { inbox, jev, writer, now: this.deps.now, zone: m.zone, names, newId: this.deps.newId };
      this.inbox = inbox;
      this.mode = m.mode;
      this.listen = m.listen;
      this.emit({ t: 'ready', v: PROTOCOL_VERSION, mode: this.mode, listen: this.listen });
    } catch (err) {
      this.emit({ t: 'error', kind: err instanceof InboxError ? cheslyKind(err) : 'chesly_down' });
    } finally {
      this.opening = false;
    }
  }

  // ---- lines ----

  private newTurn(held: boolean): Turn {
    return new Turn({ ...this.turnDeps!, emit: (e) => this.emit(e) }, { held, lens: this.lensPerson() });
  }

  /** A line that has ended. It replaces the line in flight and the draft that waits, unless it is not a sentence. */
  private async line(text: string, held: boolean, started: Turn | null = null): Promise<void> {
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    if (words === 0 || (words < 2 && !held)) {
      if (started) this.kill(started);
      return;
    }
    this.cancelAll(started);
    this.forgetDraft();
    const turn = started ?? this.newTurn(held);
    this.running = turn;
    this.last = turn;
    const end = await turn.final(text);
    if (this.running === turn) this.running = null;
    this.ended(turn, end);
  }

  private async other(): Promise<void> {
    const turn = this.last;
    if (!turn || this.running || this.dead.has(turn)) return;
    const stash = this.draft;
    if (stash) this.deps.clearTimer(stash.timer);
    this.draft = null;
    this.running = turn;
    const end = await turn.other();
    if (this.running === turn) this.running = null;
    if (stash && end.kind === 'draft' && end.id === stash.id) {
      if (!this.dead.has(turn)) this.keepDraft(stash.id, stash.person, stash.text, stash.at);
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
        this.see(end.person);
        break;
      case 'command':
        if (end.command === 'scratch') {
          this.forgetDraft();
          this.emit({ t: 'dismiss', why: 'scratched' });
        } else {
          this.setOffRecord(true);
        }
        break;
      case 'nothing':
        break;
    }
    this.maybeRenew();
  }

  private setOffRecord(off: boolean): void {
    this.offRecord = off;
    if (off) this.closeStt();
    if (off && this.pending) {
      this.kill(this.pending);
      this.pending = null;
    }
    this.emit({ t: 'offrecord', off });
  }

  // ---- speech to text ----

  private hold(on: boolean): void {
    const was = this.holding;
    this.holding = on;
    if (on) {
      this.endHoldTail();
      return;
    }
    if (!was) return;
    // The line said during the hold ends with it: ask for its text now, and treat it as held when it comes.
    this.endHoldTail();
    this.holdTail = this.timer(() => { this.holdTail = null; }, HOLD_TAIL_MS);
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
    const hear = (text: string, final: boolean) => {
      if (gen !== this.sttGen) return;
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
          this.closeStt();
          this.emit({ t: 'error', kind: 'speech' });
        },
      },
    ).then(
      (stt) => {
        if (gen !== this.sttGen) { stt.close(); return; }
        const frames = this.sttOpening ?? [];
        const commit = this.sttCommit;
        this.sttOpening = null;
        this.sttCommit = false;
        this.stt = stt;
        for (const pcm of frames) stt.audio(pcm);
        if (commit) stt.commit();
      },
      () => {
        if (gen !== this.sttGen) return;
        this.closeStt();
        this.emit({ t: 'error', kind: 'speech' });
      },
    );
  }

  /** Closes speech to text, or drops it while it opens. The next audio frame opens it again. */
  private closeStt(): void {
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
      this.maybeRenew();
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
      this.maybeRenew();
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

  private maybeRenew(): void {
    if (this.renewed || this.closed || this.calls < this.deps.callBudget) return;
    if (this.running || this.pending || this.draft || this.sending > 0) return;
    this.renewed = true;
    this.emit({ t: 'renew' });
  }

  private tokens(t: number): void {
    this.deps.jevAllowed(t).then((ok) => { if (!ok) this.stop(); }, () => {});
  }

  /** The sample inbox's daily cap: no more lines in this session. */
  private stop(): void {
    if (this.stopped || this.closed) return;
    this.stopped = true;
    this.closeStt();
    this.cancelAll();
    this.forgetDraft();
    this.emit({ t: 'error', kind: 'off' });
  }

  // ---- helpers ----

  private cancelAll(except: Turn | null = null): void {
    for (const t of [this.pending, this.running]) if (t && t !== except) this.kill(t);
    if (this.pending !== except) this.pending = null;
    if (this.running !== except) this.running = null;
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
    if (!this.closed) this.deps.emit(e);
  }
}

function cheslyKind(err: InboxError): 'chesly_key' | 'chesly_plan' | 'chesly_down' {
  return err.kind === 'key' || err.kind === 'scope' ? 'chesly_key' : err.kind === 'plan' ? 'chesly_plan' : 'chesly_down';
}
