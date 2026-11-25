import Anthropic from '@anthropic-ai/sdk';
import { PLEDGE_WORDS_MAX } from '../engine/pledges';
import { clean, systemFor, userFor, type WriteJob } from './prompts';

/** skipped: a whisper's writer was not sure, or an overheard line asked nothing, and it said so with "Skip.". empty: a tell had no words to send, or a reply nothing to suggest. */
export type WriteResult = { ok: true; text: string } | { ok: false; why: 'declined' | 'notfound' | 'failed' | 'skipped' | 'empty' };

export interface Writer { write(job: WriteJob, onWords: (soFar: string) => void, signal?: AbortSignal): Promise<WriteResult> }

export interface StreamLike extends AsyncIterable<{ type: string; delta?: { type: string; text?: string } }> {
  finalMessage(): Promise<{ stop_reason: string | null }>;
}

export interface AnthropicLike {
  beta: { messages: { stream(params: Record<string, unknown>, options?: { signal?: AbortSignal }): StreamLike } };
}

/** The real client: no SDK retries, since the writer hedges and retries a rate limit itself. */
export function anthropicClient(apiKey: string): AnthropicLike {
  const client = new Anthropic({ apiKey, maxRetries: 0 });
  return {
    beta: {
      messages: {
        // The SDK's stream() is generic over its params, and a message_delta event's delta has no `type`,
        // so the real stream is adapted here; the writer checks `delta?.type` at run time.
        stream: (params, options) =>
          client.beta.messages.stream(params as unknown as Parameters<typeof client.beta.messages.stream>[0], options) as unknown as StreamLike,
      },
    },
  };
}

const FAILED: WriteResult = { ok: false, why: 'failed' };
/** A line a little over the prompt's limit is shown as written; only a runaway this long reads as failed. */
// A gist sits above a message: a longer one shows the message alone. A whisper that runs on is not one he is sure of.
// A promise's first line is at most 16 words (the prompt asks for 10); its two hidden lines are not counted.
export const MAX_WORDS = { tell: 40, reply: 30, ask: 40, summary: 40, inbox: 40, gist: 20, chat: 40, whisper: 20, pledge: PLEDGE_WORDS_MAX, promises: 40, nudge: 30, confirm: 3 } as const;
const NOT_FOUND = 'not found.';
const SKIP = 'skip.';
const NOTHING_TO_SEND = 'nothing to send.';
const NOTHING_TO_SUGGEST = 'nothing to suggest.';
/** The kinds of job whose "Not found." means nothing was found. */
const FINDS = new Set<WriteJob['kind']>(['ask', 'summary']);

/** A job that may end in "Skip.": a whisper, a promise, or a line nobody spoke to him. */
function skippable(job: WriteJob): boolean {
  return job.kind === 'whisper' || job.kind === 'pledge' || ('overheard' in job && job.overheard === true);
}

/** What of a text is shown: all of it, or for a promise its first line only (the two after it are never shown). */
function shownOf(job: WriteJob, text: string): string {
  return clean(job.kind === 'pledge' ? text.trimStart().split('\n')[0] : text);
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** The inbox and what is new are at most this many words on the lens. */
const CAPPED: Partial<Record<WriteJob['kind'], number>> = { summary: 16, inbox: 16, promises: 16 };
const CLAUSE_MIN = 4;   // the fewest words a cut answer keeps

/** An answer over its cap, cut after the last clause that ends within it; as written when none does. */
function capped(job: WriteJob, text: string): string {
  const cap = CAPPED[job.kind];
  const words = text.split(/\s+/).filter(Boolean);
  if (cap === undefined || words.length <= cap) return text;
  for (let i = cap - 1; i >= CLAUSE_MIN - 1; i--) {
    if (/[.;:!?]$/u.test(words[i])) return words.slice(0, i + 1).join(' ').replace(/[;:]$/u, '.');
  }
  return text;
}

/** A whisper or an answer about anything ends with a full stop: one that ends in a letter or a digit gets one. */
function stopped(job: WriteJob, text: string): string {
  return (job.kind === 'whisper' || job.kind === 'chat') && /[\p{L}\p{N}]$/u.test(text) ? `${text}.` : text;
}

// ---- an answer of his own that corrects itself ----

/** His own answers: to a question about anything, a whisper, and a follow-up to either (which is one of the two). */
const OWN = new Set<WriteJob['kind']>(['chat', 'whisper']);
const OPENERS = ['wait', 'correction', 'sorry', 'actually', 'oops', 'let me'];
const OPENS = new RegExp(`^(?:${OPENERS.join('|')})(?![\\p{L}])[\\s,:;.!-]*`, 'iu');
/** What is left of a correcting sentence that only says it corrects: "fix typo", "let me check". */
const ONLY_FIXING = /^(?:fix|fixing|typo|check|checking|correct|correcting|rephrase|again|one moment|i mean)\b/iu;

function sentencesOf(text: string): string[] {
  return text.trim().split(/(?<=[.!?])\s+/u).filter((x) => x !== '');
}

/**
 * Seen live: "14 June 1946. Wait, fix typo. 14 June 1946.". When a sentence after the first opens by correcting itself (Wait,
 * Correction, Sorry, Actually, Oops, Let me), only what follows it is kept. When nothing follows it, what it says after its
 * opening (after a colon, when it has one) is the answer, unless it only says it corrects: then the answer before it stands.
 */
export function selfCorrected(text: string): string {
  const sentences = sentencesOf(text);
  const at = sentences.findLastIndex((x, i) => i > 0 && OPENS.test(x));
  if (at < 0) return text;
  if (at < sentences.length - 1) return sentences.slice(at + 1).join(' ');
  let rest = sentences[at].replace(OPENS, '');
  if (rest.includes(':')) rest = rest.slice(rest.lastIndexOf(':') + 1).trim();
  if (rest === '' || ONLY_FIXING.test(rest)) return sentences.slice(0, at).join(' ');
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/** Whether words still coming may be a correction of his own answer: a sentence after the first that opens with one, or may yet. */
function mayCorrect(text: string): boolean {
  const sentences = sentencesOf(text);
  const last = sentences.at(-1)?.toLowerCase() ?? '';
  return sentences.some((x, i) => i > 0 && OPENS.test(x)) || (sentences.length > 1 && OPENERS.some((o) => o.startsWith(last)));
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
    system: systemFor(job.kind),
    messages: [{ role: 'user', content: userFor(job, zone) }],
  };
}

type Outcome =
  | { kind: 'done'; text: string; stop: string | null }
  | { kind: 'error' }
  | { kind: 'lost' };   // another request wrote first, or everything was stopped

export function createWriter(opts: {
  client: AnthropicLike;
  zone: string;
  hedgeMs?: number;
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
}): Writer {
  const hedgeMs = opts.hedgeMs ?? 900;
  const sleep = opts.sleep ?? defaultSleep;

  return {
    write(job, onWords, signal) {
      if (signal?.aborted) return Promise.resolve(FAILED);

      return new Promise<WriteResult>((resolve) => {
        const controllers: AbortController[] = [];
        const hedge = new AbortController();
        let params = paramsFor(job, opts.zone);
        let winner: number | null = null;
        let running = 0;
        let finished = false;
        let shown = '';

        const finish = (result: WriteResult) => {
          if (finished) return;
          finished = true;
          hedge.abort();
          for (const c of controllers) c.abort();
          signal?.removeEventListener('abort', onCallerAbort);
          resolve(signal?.aborted ? FAILED : result);
        };
        const onCallerAbort = () => finish(FAILED);
        signal?.addEventListener('abort', onCallerAbort, { once: true });

        const read = (o: Extract<Outcome, { kind: 'done' }>): WriteResult => {
          if (o.stop === 'refusal') return { ok: false, why: 'declined' };
          const shown = shownOf(job, o.text);
          if (!shown) return FAILED;
          if (FINDS.has(job.kind) && /^not found\.?$/i.test(shown)) return { ok: false, why: 'notfound' };
          if (skippable(job) && /^skip\.?$/i.test(shown)) return { ok: false, why: 'skipped' };
          if (job.kind === 'tell' && /^nothing to send\.?$/i.test(shown)) return { ok: false, why: 'empty' };
          if (job.kind === 'reply' && /^nothing to suggest\.?$/i.test(shown)) return { ok: false, why: 'empty' };
          if (wordCount(shown) > MAX_WORDS[job.kind]) return FAILED;
          // A promise comes back with its lines, for the caller to read; anything else as the one line shown.
          return { ok: true, text: job.kind === 'pledge' ? o.text : stopped(job, capped(job, OWN.has(job.kind) ? selfCorrected(shown) : shown)) };
        };

        const run = async (i: number): Promise<Outcome> => {
          const ctrl = new AbortController();
          controllers[i] = ctrl;
          if (finished) ctrl.abort();
          let retried = false;
          for (;;) {
            let text = '';
            try {
              const stream = opts.client.beta.messages.stream(params, { signal: ctrl.signal });
              for await (const ev of stream) {
                if (ctrl.signal.aborted || finished) return { kind: 'lost' };
                if (ev.type !== 'content_block_delta' || ev.delta?.type !== 'text_delta' || !ev.delta.text) continue;
                if (winner === null) {
                  winner = i;
                  hedge.abort();
                  controllers.forEach((c, j) => { if (j !== i) c.abort(); });
                } else if (winner !== i) {
                  ctrl.abort();
                  return { kind: 'lost' };
                }
                text += ev.delta.text;
                const now = shownOf(job, text);
                // An answer that may still turn out to be "Not found.", "Skip." or "Nothing to send." is held back until it cannot.
                const lower = now.toLowerCase();
                const maybeNotFound = FINDS.has(job.kind) && NOT_FOUND.startsWith(lower);
                const maybeSkip = skippable(job) && SKIP.startsWith(lower);
                const maybeEmpty = (job.kind === 'tell' && NOTHING_TO_SEND.startsWith(lower)) || (job.kind === 'reply' && NOTHING_TO_SUGGEST.startsWith(lower));
                // A correction of his own is never shown as it streams: the answer comes whole, corrected.
                const correcting = OWN.has(job.kind) && mayCorrect(now);
                if (now && now !== shown && !maybeNotFound && !maybeSkip && !maybeEmpty && !correcting) {
                  shown = now;
                  onWords(now);
                }
              }
              if (ctrl.signal.aborted || finished) return { kind: 'lost' };
              const final = await stream.finalMessage();
              return { kind: 'done', text: text.trim(), stop: final.stop_reason };
            } catch (e) {
              if (ctrl.signal.aborted || finished) return { kind: 'lost' };
              if (i === 0 && !retried && text === '' && winner === null && isRateLimit(e)) {
                retried = true;
                const { speed: _speed, ...standard } = params;
                params = standard;
                continue;
              }
              return { kind: 'error' };
            }
          }
        };

        const start = (i: number) => {
          running++;
          void run(i).then((o) => {
            running--;
            if (finished) return;
            if (o.kind === 'done' && (o.stop === 'refusal' || o.text || winner === i)) return finish(read(o));
            if (winner === i) return finish(FAILED);
            if (running === 0) finish(o.kind === 'done' ? read(o) : FAILED);
          });
        };

        start(0);
        if (hedgeMs > 0) {
          sleep(hedgeMs, hedge.signal).then(
            () => { if (!finished && !hedge.signal.aborted && winner === null && running > 0) start(1); },
            () => {},
          );
        }
      });
    },
  };
}
