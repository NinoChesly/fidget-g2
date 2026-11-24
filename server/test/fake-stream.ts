// A fetch whose answers are live server-sent event streams the test writes into, and a clock for a watch's life.
// Nothing here touches the network.

import type { WatchLife } from '../src/inbox/types';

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
