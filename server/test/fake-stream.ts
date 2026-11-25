// A fetch whose answers are live server-sent event streams the test writes into, and a clock for a watch's life.
// Nothing here touches the network.

import type { WatchLife } from '../src/inbox/types';
import type { AnthropicLike, StreamLike } from '../src/writer/claude';

export interface StreamConn {
  url: string;
  headers: Record<string, string>;   // names lower-cased
  push(text: string): void;           // more bytes of the stream
  end(): void;                        // the server closes the stream
  readonly aborted: boolean;          // the reader let go of it
}

/** An answer: an open stream, a status with a JSON body, or a fetch that throws. */
export type StreamAnswer = { stream: true } | { status: number; json?: unknown } | { throws: true };

/** Each call takes the next answer, and opens a stream when none is left. */
export function streamFetch(answers: StreamAnswer[] = []): { fetch: typeof fetch; conns: StreamConn[]; calls: { url: string; headers: Record<string, string> }[] } {
  const conns: StreamConn[] = [];
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const queue = [...answers];
  const encoder = new TextEncoder();

  const f = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((value, name) => { headers[name.toLowerCase()] = value; });
    calls.push({ url, headers });
    const signal = init?.signal ?? undefined;
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    const answer = queue.shift();
    if (answer && 'throws' in answer) throw new TypeError('fetch failed');
    if (answer && 'status' in answer) return new Response(answer.json === undefined ? null : JSON.stringify(answer.json), { status: answer.status });

    let controller!: ReadableStreamDefaultController<Uint8Array>;
    let done = false;
    let aborted = false;
    const body = new ReadableStream<Uint8Array>({
      start(c) { controller = c; },
      cancel() { aborted = true; done = true; },
    });
    signal?.addEventListener('abort', () => {
      aborted = true;
      if (!done) { done = true; controller.error(new DOMException('aborted', 'AbortError')); }
    }, { once: true });
    conns.push({
      url, headers,
      push: (text) => { if (!done) controller.enqueue(encoder.encode(text)); },
      end: () => { if (!done) { done = true; controller.close(); } },
      get aborted() { return aborted; },
    });
    return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
  return { fetch: f as typeof fetch, conns, calls };
}

/** Lets every pending promise callback and stream read run. */
export const drain = async () => { for (let i = 0; i < 30; i += 1) await new Promise<void>((r) => setTimeout(r, 0)); };

/** A watch's life on a clock that moves only when the test says. */
export function fakeLife() {
  const ctrl = new AbortController();
  let t = 0;
  let timers: { at: number; fn: () => void }[] = [];
  const life: WatchLife = {
    signal: ctrl.signal,
    after(ms, fn) {
      const timer = { at: t + ms, fn };
      timers.push(timer);
      return () => { timers = timers.filter((x) => x !== timer); };
    },
  };
  return {
    life,
    end: () => ctrl.abort(),
    waits: () => timers.map((x) => x.at - t),
    async advance(ms: number) {
      const end = t + ms;
      for (;;) {
        await drain();
        const due = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        timers = timers.filter((x) => x !== due);
        t = due.at;
        due.fn();
      }
      t = end;
      await drain();
    },
  };
}

/** One server-sent event, as the Chesly stream writes it. */
export function sse(id: string, type: string, data: unknown): string {
  return `id: ${id}\nevent: ${type}\ndata: ${JSON.stringify({ id, type, timestamp: '2026-11-24T16:00:00.000Z', data })}\n\n`;
}

/** A message event's data: a direct chat by default, written by the other person. */
export function said(o: { id?: string; chat?: string; name?: string; text?: string | null; type?: string; me?: boolean; deleted?: boolean } = {}) {
  const chat = o.chat ?? 'chat_mia';
  return {
    message: {
      id: o.id ?? 'msg_1', chat_id: chat, sender: { name: o.name ?? 'Mia Korhonen', is_me: o.me ?? false },
      text: o.text === undefined ? 'I got us the table by the window.' : o.text, truncated: false, type: 'text', media: null,
      sent_at: '2026-11-24T16:00:20.000Z', edited: false, deleted: o.deleted ?? false, reply_to: null, delivery: null,
    },
    chat: { id: chat, name: o.name ?? 'Mia Korhonen', network: 'telegram', type: o.type ?? 'dm' },
  };
}

// ---- a writer's stream, event by event ----

/** One event of a scripted writer request, at its time in ms from the request's start (right after the one before when left out). */
export type ClaudeStep =
  | { start: true; at?: number }                                  // message_start
  | { thinking: true; at?: number }                               // a block of thinking, begun and ended
  | { text: string; at?: number }                                 // more words
  | { tool: { id: string; input: unknown }; at?: number }         // a look is called
  | { fail: number; at?: number };                                // the request fails with this status

/** A request's events in order; stop: the stop reason message_delta carries (tool_use when it calls a look, else end_turn). */
export interface ClaudeScript { steps: ClaudeStep[]; stop?: string }

function abortError(): Error {
  return Object.assign(new Error('aborted'), { name: 'AbortError' });
}

function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
    const onAbort = () => { clearTimeout(timer); reject(abortError()); };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** A writer request that only writes these words, all at once, with nothing before them. */
export const wrote = (text: string): ClaudeScript => ({ steps: [{ text }] });

/**
 * An Anthropic client whose requests follow scripts, with the events a real stream sends: message_start, a thinking block, a text
 * block with its words, a tool call, then message_delta with the stop reason and message_stop. Scripts are taken one per request
 * in order (the last repeats), or picked by a function of the request. Waits run on setTimeout, so a test's fake timers drive them.
 */
export function claudeStreams(
  scripts: ClaudeScript[] | ((params: Record<string, unknown>, n: number) => ClaudeScript),
): AnthropicLike & { calls: Record<string, unknown>[]; aborted: boolean[] } {
  const calls: Record<string, unknown>[] = [];
  const aborted: boolean[] = [];
  return {
    calls,
    aborted,
    beta: {
      messages: {
        stream(params, options): StreamLike {
          const n = calls.length;
          calls.push(params);
          aborted.push(false);
          const signal = options?.signal;
          signal?.addEventListener('abort', () => { aborted[n] = true; }, { once: true });
          const script = typeof scripts === 'function' ? scripts(params, n) : scripts[Math.min(n, scripts.length - 1)] ?? { steps: [] };
          const tools = script.steps.flatMap((s) => ('tool' in s ? [s.tool] : []));
          const text = script.steps.flatMap((s) => ('text' in s ? [s.text] : [])).join('');
          const thought = script.steps.some((s) => 'thinking' in s);
          const stop = script.stop ?? (tools.length > 0 ? 'tool_use' : 'end_turn');
          async function* events() {
            let t = 0;
            let inText = false;
            for (const step of script.steps) {
              if (step.at !== undefined && step.at > t) {
                await pause(step.at - t, signal);
                t = step.at;
              }
              if (signal?.aborted) throw abortError();
              if ('fail' in step) throw Object.assign(new Error(`status ${step.fail}`), { status: step.fail });
              if ('start' in step) yield { type: 'message_start' };
              else if ('thinking' in step) {
                yield { type: 'content_block_start', content_block: { type: 'thinking' } };
                yield { type: 'content_block_delta', delta: { type: 'thinking_delta' } };
                yield { type: 'content_block_stop' };
              } else if ('text' in step) {
                if (!inText) yield { type: 'content_block_start', content_block: { type: 'text' } };
                inText = true;
                yield { type: 'content_block_delta', delta: { type: 'text_delta', text: step.text } };
              } else {
                if (inText) yield { type: 'content_block_stop' };
                inText = false;
                yield { type: 'content_block_start', content_block: { type: 'tool_use' } };
                yield { type: 'content_block_stop' };
              }
            }
            if (inText) yield { type: 'content_block_stop' };
            yield { type: 'message_delta', delta: { stop_reason: stop } };
            yield { type: 'message_stop' };
          }
          const iterable = events();
          return {
            [Symbol.asyncIterator]: () => iterable,
            finalMessage: async () => ({
              stop_reason: stop,
              content: [
                ...(thought ? [{ type: 'thinking', thinking: '', signature: 'sig' }] : []),
                ...(text ? [{ type: 'text', text }] : []),
                ...tools.map((tool) => ({ type: 'tool_use', id: tool.id, name: 'look', input: tool.input })),
              ],
            }),
          };
        },
      },
    },
  };
}
