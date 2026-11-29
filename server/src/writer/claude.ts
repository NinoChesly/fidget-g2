import Anthropic from '@anthropic-ai/sdk';
import { isRefused } from '../rest';
import { LOOK_TOOL, WAITING_CHARS, WAITING_WORDS, clean, systemFor, userFor, type WriteJob } from './prompts';

/**
 * skipped: a whisper's writer was not sure, or an overheard line asked nothing, and it said so with "Skip.". empty: a tell had no
 * words to send, or a reply nothing to suggest; a reply to a new message nobody asked about, with no line naming what it answers,
 * is none too.
 */
// mine: the writer of general answers handed the question back: it is about the wearer's own things, answered from the inbox
export type WriteResult = { ok: true; text: string } | { ok: false; why: 'declined' | 'notfound' | 'failed' | 'skipped' | 'empty' | 'mine' | 'teach' };

/**
 * A line the lens never sees, at the head of an answer: which of their messages a draft answers, what it took from a look, the
 * message an answer came from or leads with (for the inbox, the chat).
 */
export type HeadKey = 'answers' | 'uses' | 'from';

export interface WriteHooks {
  /** A head line, as soon as it is whole (from a request read whole, once it has ended): its key and what follows the colon, as written. */
  head?: (key: HeadKey, value: string) => void;
  /** The writer looks in another chat of the wearer's: what it found, as the tool's answer. Offered only to a message to send or a reply. */
  look?: (name: string, what: string) => Promise<string>;
}

export interface Writer { write(job: WriteJob, onWords: (soFar: string) => void, signal?: AbortSignal, hooks?: WriteHooks): Promise<WriteResult> }

/** A stream's events: a block's start (text, thinking or a tool call), its deltas, and message_delta, whose delta has no type but the stop reason. */
export interface StreamLike extends AsyncIterable<{ type: string; delta?: { type?: string; text?: string; stop_reason?: string | null }; content_block?: { type: string } }> {
  finalMessage(): Promise<{ stop_reason: string | null; content?: unknown[] }>;
}

export interface AnthropicLike {
  beta: { messages: { stream(params: Record<string, unknown>, options?: { signal?: AbortSignal }): StreamLike } };
}

/**
 * A request with its instructions marked for the provider's prompt cache. A kind's instructions are the same words in every
 * request, so every request after the first reads them from the cache, at a twentieth of their price, for five minutes after
 * each use; fast mode and standard speed keep a cache each. What the model reads is the same words in the same place.
 * Instructions under the provider's least length to cache (512 tokens) are read as before, with no error.
 */
export function cached(params: Record<string, unknown>): Record<string, unknown> {
  const system = params.system;
  if (typeof system !== 'string' || system === '') return params;
  return { ...params, system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }] };
}

/**
 * The real client: no SDK retries, since the writer hedges and retries a rate limit itself. Every request goes out with its
 * instructions marked for the cache. fetch is a test seam: a test's own, so that it sends nothing.
 */
export function anthropicClient(apiKey: string, fetch?: typeof globalThis.fetch): AnthropicLike {
  const client = new Anthropic({ apiKey, maxRetries: 0, ...(fetch ? { fetch } : {}) });
  return {
    beta: {
      messages: {
        // The SDK's stream() is generic over its params, so the real stream is adapted here; the writer checks
        // `delta?.type` at run time.
        stream: (params, options) =>
          client.beta.messages.stream(cached(params) as unknown as Parameters<typeof client.beta.messages.stream>[0], options) as unknown as StreamLike,
      },
    },
  };
}

const FAILED: WriteResult = { ok: false, why: 'failed' };
// The most a request may wait for its first event (its start, a block of thinking or a word), and between two events after it.
export const FIRST_EVENT_MS = 15_000;
export const EVENT_GAP_MS = 6_000;
/** A line a little over the prompt's limit is shown as written; only a runaway this long reads as failed. */
// A gist sits above a message: a longer one shows the message alone. A whisper that runs on is not one he is sure of.
// A promise is never failed for its length (last-rules): the prompt asks for a short one, and pledges.ts fits a runaway to the wire.
export const MAX_WORDS = { tell: 40, reply: 30, ask: 40, summary: 40, inbox: 40, gist: 20, chat: 40, whisper: 20, promises: 40, nudge: 30, confirm: 3, recall: 30 } as const;
/** The kinds of job whose "Not found." means nothing was found. */
const FINDS = new Set<WriteJob['kind']>(['ask', 'summary', 'recall']);

/** A job that may end in "Skip.": a whisper, a promise, or a line nobody spoke to him. */
function skippable(job: WriteJob): boolean {
  return job.kind === 'whisper' || job.kind === 'pledge' || ('overheard' in job && job.overheard === true);
}

/** A reply the writer gives in place of an answer, on a line of its own: what it means, and the jobs it is asked of. */
interface SetReply { text: string; why: 'notfound' | 'skipped' | 'empty' | 'mine' | 'teach'; asked: (job: WriteJob) => boolean }
const SET_REPLIES: SetReply[] = [
  { text: 'not found.', why: 'notfound', asked: (job) => FINDS.has(job.kind) },
  { text: 'skip.', why: 'skipped', asked: skippable },
  { text: 'nothing to send.', why: 'empty', asked: (job) => job.kind === 'tell' },
  { text: 'nothing to suggest.', why: 'empty', asked: (job) => job.kind === 'reply' },
  { text: 'mine.', why: 'mine', asked: (job) => job.kind === 'chat' },
  { text: 'teach.', why: 'teach', asked: (job) => job.kind === 'chat' },
];

/** The set reply a whole line is, in any case, with or without its full stop. */
function setIn(line: string, sets: SetReply[]): SetReply | undefined {
  const l = clean(line).toLowerCase();
  return l === '' ? undefined : sets.find((s) => l === s.text || l === s.text.slice(0, -1));
}

/** Whether a line still being written may yet become a set reply. */
function maySet(line: string, sets: SetReply[]): boolean {
  const l = clean(line).toLowerCase();
  return sets.some((s) => s.text.startsWith(l));
}

/** The kinds whose shown text is one line: a promise (its two lines after it are never shown), and a message or reply (a note after it is never sent). */
const ONE_LINE = new Set<WriteJob['kind']>(['pledge', 'tell', 'reply']);

/** What of a text is shown: all of it, or for a promise, a message or a reply its first line only. */
function shownOf(job: WriteJob, text: string): string {
  return clean(ONE_LINE.has(job.kind) ? text.trimStart().split('\n')[0] : text);
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** The inbox and what is new are at most this many words on the lens. */
const CAPPED: Partial<Record<WriteJob['kind'], number>> = { summary: 16, inbox: 16, promises: 16 };
const CLAUSE_MIN = 4;   // the fewest words a cut answer keeps

/** Whether a job answers the lens's own question, who is waiting on the wearer. */
function whoIsWaiting(job: WriteJob): boolean {
  return job.kind === 'inbox' && job.waiting === true;
}

/** The most words of a job's answer on the lens: its kind's, and for who is waiting, two rows of the home card; none for a kind with no cap. */
function capOf(job: WriteJob): number | undefined {
  return whoIsWaiting(job) ? WAITING_WORDS : CAPPED[job.kind];
}

/** The most characters of a job's answer on the lens: for who is waiting, two rows of the home card; none for any other. */
function charsOf(job: WriteJob): number | undefined {
  return whoIsWaiting(job) ? WAITING_CHARS : undefined;
}

/** Whether the first n words of a text are within a job's caps, in words and in characters. */
function within(job: WriteJob, words: string[], n: number): boolean {
  const cap = capOf(job);
  const chars = charsOf(job);
  return (cap === undefined || n <= cap) && (chars === undefined || words.slice(0, n).join(' ').length <= chars);
}

/**
 * An answer over its caps, cut after the last clause that ends within them; one over its characters with no such clause, after
 * the last comma within them, which becomes a full stop; as written otherwise.
 */
function capped(job: WriteJob, text: string): string {
  const words = text.split(/\s+/).filter(Boolean);
  if (within(job, words, words.length)) return text;
  for (let i = words.length - 1; i >= CLAUSE_MIN - 1; i--) {
    if (within(job, words, i + 1) && /[.;:!?]$/u.test(words[i])) return words.slice(0, i + 1).join(' ').replace(/[;:]$/u, '.');
  }
  const chars = charsOf(job);
  if (chars !== undefined && words.join(' ').length > chars) {
    for (let i = words.length - 1; i >= CLAUSE_MIN - 1; i--) {
      if (within(job, words, i + 1) && /,$/u.test(words[i])) return words.slice(0, i + 1).join(' ').replace(/,$/u, '.');
    }
  }
  return text;
}

/**
 * For a capped kind, a text still being written up to its last clause end within the caps: all that capped() could keep of it,
 * so the answer is never shorter than what the lens typed. whole: whether its last word is whole (more text came after it).
 */
function clauses(job: WriteJob, text: string, whole: boolean): string {
  if (capOf(job) === undefined) return text;
  const words = text.split(/\s+/).filter(Boolean);
  for (let i = (whole ? words.length : words.length - 1) - 1; i >= 0; i--) {
    if (within(job, words, i + 1) && /[.;:!?]$/u.test(words[i])) return words.slice(0, i + 1).join(' ');
  }
  return '';
}

/**
 * What of a text still being written may be shown: nothing more once a whole line is a set reply, never a last line that may yet
 * become one, and for a capped kind only whole clauses within the cap.
 */
function streamed(job: WriteJob, body: string, sets: SetReply[]): string {
  const lines = body.split('\n');
  const held = maySet(lines[lines.length - 1], sets);
  if (held) lines.pop();
  if (lines.some((l) => setIn(l, sets) !== undefined)) return '';
  const kept = lines.join('\n');
  return clauses(job, shownOf(job, kept), held || /\s$/u.test(kept));
}

/** A whisper or an answer about anything ends with a full stop: one that ends in a letter or a digit gets one. */
function stopped(job: WriteJob, text: string): string {
  return (job.kind === 'whisper' || job.kind === 'chat') && /[\p{L}\p{N}]$/u.test(text) ? `${text}.` : text;
}

function defaultSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(() => { signal.removeEventListener('abort', done); resolve(); }, ms);
    const done = () => { clearTimeout(timer); resolve(); };
    signal.addEventListener('abort', done, { once: true });
  });
}

function isRateLimit(e: unknown): boolean {
  if (e instanceof Anthropic.RateLimitError) return true;
  return typeof e === 'object' && e !== null && (e as { status?: unknown }).status === 429;
}

function paramsFor(job: WriteJob, zone: string): Record<string, unknown> {
  return {
    model: 'claude-opus-5-5',
    speed: 'fast',
    output_config: { effort: 'low' },
    max_tokens: 1024,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: systemFor(job.kind, whoIsWaiting(job)),
    messages: [{ role: 'user', content: userFor(job, zone) }],
  };
}

/**
 * A request's params at standard speed, as its second request goes: every answer the writer gives is one word, one line or a few
 * short ones, which gain little from fast output, and when fast mode was slow to answer at all, the same request sent again was
 * slow beside it, while one at standard speed answered in its own time.
 */
function atStandardSpeed(params: Record<string, unknown>): Record<string, unknown> {
  const { speed: _speed, ...standard } = params;
  return standard;
}

type Outcome =
  | { kind: 'done'; text: string; stop: string | null; content: unknown[] }
  | { kind: 'error'; early?: true }   // early: the first request failed before it wrote, and not for a rate limit
  | { kind: 'lost' };   // another request wrote first, or everything was stopped

// ---- the lines the lens never sees, and the looks ----

/**
 * The kinds whose answer carries head lines: a message to send and a reply (answers, uses), an answer about one chat, what is new
 * with one person and an answer about the inbox (from: the message or the chat the answer comes from, or leads with).
 */
const HEADED = new Set<WriteJob['kind']>(['tell', 'reply', 'ask', 'summary', 'inbox', 'recall']);
/** The kinds that may look in another chat. */
const LOOKING = new Set<WriteJob['kind']>(['tell', 'reply']);
export const MAX_LOOKS = 2;
const HEAD_WORDS = ['answers:', 'uses:', 'from:'];
const HEAD_START = /^[ \t]*(answers|uses|from)[ \t]*:[ \t]*/i;
/** What a head line holds: numbers (L2 for a look's), or none. */
const HEAD_VALUE = /^(?:none|L?\d+(?:[ \t]*(?:,|and|&)?[ \t]*L?\d+)*)\.?/i;

/** A writer's text read for its head lines. */
interface Parsed {
  heads: [HeadKey, string][];
  /** The message: what follows the head lines, or, with nothing after them, what came before them. */
  body: string;
  /** Every line that is not a head line, with the words a head line runs on into after its value. */
  lines: string[];
  /** While the text still comes: a line that may yet be a head line, or words after a head value that may yet be a note. */
  pending: boolean;
}

type Piece = { head: [HeadKey, string] } | { text: string; tail?: true };

const textOf = (pieces: Piece[]): string[] => pieces.flatMap((p) => ('text' in p ? [p.text] : []));
const blank = (lines: string[]): boolean => lines.every((l) => l.trim() === '');

/**
 * Reads the head lines of a writer's text wherever they sit, one whole line each, and takes them out. A head line that runs on
 * into words on the same line keeps only its numbers: the words are a note when the message follows on the next line, and the
 * message when nothing does. The message is what follows the last head line, and text before it is a note; with nothing after
 * the head lines, it is what came between them, else what came before the first (an answer written before its from: line).
 * after: only what follows the head lines is ever the message. While the text is still coming (done false), its last line may
 * still grow: one that may yet be a head line is pending, and nothing of it is read; only what follows the head lines is shown.
 */
function parse(text: string, done: boolean, after = false): Parsed {
  const all = text.split('\n');
  const open = done ? null : all.pop()!;
  const heads: [HeadKey, string][] = [];
  const pieces: Piece[] = [];
  for (const line of all) {
    const start = HEAD_START.exec(line);
    if (!start) {
      pieces.push({ text: line });
      continue;
    }
    const rest = line.slice(start[0].length).trim();
    const value = HEAD_VALUE.exec(rest);
    const head: [HeadKey, string] = [start[1].toLowerCase() as HeadKey, value ? value[0] : rest];
    heads.push(head);
    pieces.push({ head });
    const tail = value ? rest.slice(value[0].length).trim() : '';
    if (tail) pieces.push({ text: tail, tail: true });
  }
  let pending = false;
  if (open !== null) {
    const lower = open.trimStart().toLowerCase();
    if (HEAD_START.test(open) || (lower !== '' && HEAD_WORDS.some((w) => w.startsWith(lower)))) pending = true;
    else pieces.push({ text: open });
  }
  const lines = textOf(pieces);
  const at = pieces.flatMap((p, i) => ('head' in p ? [i] : []));
  if (at.length === 0) return { heads, body: lines.join('\n'), lines, pending };
  const first = at[0];
  const last = at[at.length - 1];
  const next = pieces[last + 1];
  const tail = next && 'tail' in next ? next.text : null;
  const below = textOf(pieces.slice(tail === null ? last + 1 : last + 2));
  if (!blank(below)) return { heads, body: below.join('\n'), lines, pending };
  if (tail !== null) return done ? { heads, body: tail, lines, pending } : { heads, body: '', lines, pending: true };
  if (!done || after) return { heads, body: '', lines, pending };
  const between = textOf(pieces.slice(first + 1, last));
  return { heads, body: (blank(between) ? textOf(pieces.slice(0, first)) : between).join('\n'), lines, pending };
}

/** The head lines of a text, wherever they sit, and the message, which is what the lens shows; see parse(). */
export function splitHead(text: string, done: boolean): { heads: [HeadKey, string][]; body: string; pending: boolean } {
  const { heads, body, pending } = parse(text, done);
  return { heads, body, pending };
}

/** The numbers a head line names: 7 and 9 for "answers: 7 9", 2 for "uses: L2"; none for "none" or anything unreadable. */
export function headNumbers(value: string): number[] {
  if (/^none\b/i.test(value.trim())) return [];
  return [...value.matchAll(/L?(\d+)/gi)].map((m) => Number(m[1])).filter((n) => Number.isInteger(n) && n > 0);
}

interface ToolUse { id: string; input: unknown }

function toolUses(content: unknown[]): ToolUse[] {
  return content.flatMap((b) => {
    const block = b as { type?: unknown; id?: unknown; name?: unknown; input?: unknown };
    return block.type === 'tool_use' && typeof block.id === 'string' && block.name === LOOK_TOOL.name ? [{ id: block.id, input: block.input }] : [];
  });
}

/** A look's input as the schema says, or null: with its input streamed eagerly, nothing else checks it. */
function lookInput(input: unknown): { name: string; what: string } | null {
  if (typeof input !== 'object' || input === null) return null;
  const { name, what } = input as { name?: unknown; what?: unknown };
  return typeof name === 'string' && name.trim() !== '' && typeof what === 'string' && what.trim() !== '' ? { name: name.trim(), what: what.trim() } : null;
}

export function createWriter(opts: {
  client: AnthropicLike;
  zone: string;
  hedgeMs?: number;
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
  /** A timer on the session's clock, for each request's limits; returns a cancel. setTimeout when left out. */
  after?: (ms: number, fn: () => void) => () => void;
  /** A test seam: other limits than FIRST_EVENT_MS and EVENT_GAP_MS; Infinity sets none. */
  limits?: { firstEventMs: number; eventGapMs: number };
  /** Every request goes at standard speed, the first of a write too (false when left out: the first goes in fast mode). */
  standardSpeed?: boolean;
}): Writer {
  const hedgeMs = opts.hedgeMs ?? 900;
  const sleep = opts.sleep ?? defaultSleep;
  const after = opts.after ?? ((ms: number, fn: () => void) => { const h = setTimeout(fn, ms); return () => clearTimeout(h); });
  const limits = opts.limits ?? { firstEventMs: FIRST_EVENT_MS, eventGapMs: EVENT_GAP_MS };

  /**
   * One request, hedged: a second one starts after hedgeMs in which the first sent no event at all, or at once when the first
   * fails before it writes (a rate limit aside, which it retries itself, and a refused key or balance, which ends it), and whichever
   * writes first is read. The second is the
   * first at standard speed. onText gets the winner's text as it grows. A request that only calls a tool (a look) wins at its call.
   */
  const hedged = (first: Record<string, unknown>, onText: (text: string) => void, signal?: AbortSignal): Promise<Outcome> => new Promise<Outcome>((resolve) => {
    const controllers: AbortController[] = [];
    const hedge = new AbortController();   // the wait before the second request
    let winner: number | null = null;
    let running = 0;
    let second = false;   // the second request has started
    let finished = false;

    const finish = (o: Outcome) => {
      if (finished) return;
      finished = true;
      hedge.abort();
      for (const c of controllers) c.abort();
      signal?.removeEventListener('abort', onCallerAbort);
      resolve(signal?.aborted ? { kind: 'lost' } : o);
    };
    const onCallerAbort = () => finish({ kind: 'lost' });
    signal?.addEventListener('abort', onCallerAbort, { once: true });

    const win = (i: number, ctrl: AbortController): boolean => {
      if (winner === null) {
        winner = i;
        hedge.abort();
        controllers.forEach((c, j) => { if (j !== i) c.abort(); });
        return true;
      }
      if (winner !== i) {
        ctrl.abort();
        return false;
      }
      return true;
    };

    // A request that sends no event for its first limit from its start, or for its second after its last one, has failed: it is
    // let go, whatever it does after.
    const run = (i: number): Promise<Outcome> => new Promise<Outcome>((resolve) => {
      const ctrl = new AbortController();
      controllers[i] = ctrl;
      let cancel = (): void => {};
      const watch = (ms: number): void => {
        cancel();
        if (!Number.isFinite(ms)) return;
        cancel = after(ms, () => {
          ctrl.abort();
          resolve({ kind: 'error' });
        });
      };
      watch(limits.firstEventMs);
      void request(i, ctrl, () => watch(limits.eventGapMs)).then((o) => {
        cancel();
        resolve(o);
      });
    });

    const request = async (i: number, ctrl: AbortController, alive: () => void): Promise<Outcome> => {
      if (finished) ctrl.abort();
      let params = i === 0 ? first : atStandardSpeed(first);
      let retried = false;
      for (;;) {
        let text = '';
        try {
          const stream = opts.client.beta.messages.stream(params, { signal: ctrl.signal });
          for await (const ev of stream) {
            if (ctrl.signal.aborted || finished) return { kind: 'lost' };
            alive();
            hedge.abort();   // any event, its start or a block of thinking, shows the request is alive: no second one after the wait
            const calls = ev.type === 'content_block_start' && ev.content_block?.type === 'tool_use';
            const words = ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta' && Boolean(ev.delta.text);
            if (!calls && !words) continue;
            if (!win(i, ctrl)) return { kind: 'lost' };
            if (!words) continue;
            text += ev.delta!.text!;
            onText(text);
          }
          if (ctrl.signal.aborted || finished) return { kind: 'lost' };
          const final = await stream.finalMessage();
          return { kind: 'done', text: text.trim(), stop: final.stop_reason, content: final.content ?? [{ type: 'text', text }] };
        } catch (e) {
          if (ctrl.signal.aborted || finished) return { kind: 'lost' };
          // A refused key or a spent balance is final: no second request.
          if (isRefused(e)) return { kind: 'error' };
          if (i === 0 && !retried && text === '' && winner === null && isRateLimit(e)) {
            retried = true;
            params = atStandardSpeed(first);
            continue;
          }
          return i === 0 && !retried && winner === null ? { kind: 'error', early: true } : { kind: 'error' };
        }
      }
    };

    const startSecond = () => {
      if (second || finished) return;
      second = true;
      hedge.abort();
      start(1);
    };

    const start = (i: number) => {
      running++;
      void run(i).then((o) => {
        running--;
        if (finished) return;
        if (o.kind === 'done' && (o.stop === 'refusal' || o.text || winner === i)) return finish(o);
        if (winner === i) return finish({ kind: 'error' });
        // The first failed before it wrote, and nothing else runs: the second request starts at once.
        if (o.kind === 'error' && o.early && hedgeMs > 0 && !second && running === 0) return startSecond();
        if (running === 0) finish(o.kind === 'done' ? o : { kind: 'error' });
      });
    };

    start(0);
    if (hedgeMs > 0) {
      sleep(hedgeMs, hedge.signal).then(
        () => { if (!finished && !hedge.signal.aborted && winner === null && running > 0) startSecond(); },
        () => {},
      );
    }
  });

  return {
    async write(job, onWords, signal, hooks) {
      if (signal?.aborted) return FAILED;
      const headed = HEADED.has(job.kind);
      const looking = hooks?.look !== undefined && LOOKING.has(job.kind);
      const base = opts.standardSpeed ? atStandardSpeed(paramsFor(job, opts.zone)) : paramsFor(job, opts.zone);
      const messages: unknown[] = [...(base.messages as unknown[])];
      // A reply to a new message nobody asked about: its message comes only after the line that names what it answers.
      const unasked = job.kind === 'reply' && job.arrived === true;
      // Read once it has ended: a request offered the look tool may still end in a look, and its words then go; a reply nobody
      // asked for shows nothing that is not its message.
      const whole = looking || unasked;
      const sets = SET_REPLIES.filter((s) => s.asked(job));
      let shown = '';
      let looks = 0;
      let answered = false;   // a line naming what the message answers came, in any request of this write

      const read = (o: Extract<Outcome, { kind: 'done' }>, view: { body: string; lines: string[] }): WriteResult => {
        if (o.stop === 'refusal') return { ok: false, why: 'declined' };
        // A set reply on any line of its own is the writer's answer, whatever else it wrote around it.
        const set = view.lines.map((l) => setIn(l, sets)).find((s) => s !== undefined);
        if (set) return { ok: false, why: set.why };
        // With no such line, an unasked reply is no suggestion: their message comes alone.
        if (unasked && !answered) return { ok: false, why: 'empty' };
        const shownText = shownOf(job, view.body);
        if (!shownText) return FAILED;
        if (job.kind !== 'pledge' && wordCount(shownText) > MAX_WORDS[job.kind]) return FAILED;   // last-rules: a promise is never failed for its length
        // A promise comes back with its lines, for the caller to read; anything else as the one line shown.
        return { ok: true, text: job.kind === 'pledge' ? view.body : stopped(job, capped(job, shownText)) };
      };

      for (;;) {
        let told = 0;   // the head lines of this request already handed to the caller
        const heads = (list: [HeadKey, string][]) => {
          for (; told < list.length; told++) {
            const [key, value] = list[told];
            if (key === 'answers') answered = true;
            hooks?.head?.(key, value);
          }
        };
        const onText = (text: string) => {
          if (whole) return;
          // What may still be a head line, or a note after a head value, is never in the body.
          const view = headed ? parse(text, false) : { heads: [], body: text };
          heads(view.heads);
          // Nothing of a request before its first head line: what comes before one is never the message.
          if (headed && view.heads.length === 0) return;
          // An answer that may still turn out to be "Not found.", "Skip." or "Nothing to send." is held back until it cannot.
          const now = streamed(job, view.body, sets);
          if (now && now !== shown) {
            shown = now;
            onWords(now);
          }
        };
        const params = looking
          ? { ...base, messages: [...messages], tools: [LOOK_TOOL], tool_choice: { type: looks >= MAX_LOOKS ? 'none' : 'auto' } }
          : { ...base, messages: [...messages] };
        const o = await hedged(params, onText, signal);
        if (signal?.aborted || o.kind !== 'done') return FAILED;
        const view = headed ? parse(o.text, true, unasked) : { heads: [], body: o.text, lines: o.text.split('\n') };
        heads(view.heads);
        const calls = o.stop === 'tool_use' && looking ? toolUses(o.content) : [];
        if (calls.length === 0) {
          const result = read(o, view);
          // Its words, once they are known to be the message, right before it: for a request read whole, and for a capped
          // answer, whose last clause is shown only once it has ended.
          if ((whole || capOf(job) !== undefined) && result.ok && result.text !== shown) {
            shown = result.text;
            onWords(result.text);
          }
          return result;
        }
        // A request that ends in a look shows none of its words: the message is written after the looks. Each call searches one
        // chat as a question about one chat does, at most MAX_LOOKS for a message, and he goes on with what came back.
        const results = await Promise.all(calls.map(async (call) => {
          const input = lookInput(call.input);
          if (looks >= MAX_LOOKS) return { type: 'tool_result', tool_use_id: call.id, is_error: true, content: 'No more looks for this message.' };
          looks += 1;
          if (!input) return { type: 'tool_result', tool_use_id: call.id, is_error: true, content: JSON.stringify({ INVALID_JSON: JSON.stringify(call.input ?? null) }) };
          try {
            return { type: 'tool_result', tool_use_id: call.id, content: await hooks!.look!(input.name, input.what) };
          } catch {
            return { type: 'tool_result', tool_use_id: call.id, is_error: true, content: 'The look failed: nothing was found.' };
          }
        }));
        if (signal?.aborted) return FAILED;
        messages.push({ role: 'assistant', content: o.content }, { role: 'user', content: results });
      }
    },
  };
}
