// One session with a running Fidget server over its WebSocket: every event it sends is logged with the time it came.

import type { ClientMessage, ServerEvent } from '@fidget/shared';

const OPEN_TRIES = 6;
const OPEN_RETRY_MS = 10_000; // the server lets one address open 60 sessions a minute

export type Hello = Extract<ClientMessage, { t: 'hello' }>;
export interface Logged { at: number; e: ServerEvent }

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Whether the text holds the word or phrase on its own, not inside a longer word, ignoring case. */
export function hasWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'iu').test(text);
}

export class Client {
  readonly log: Logged[] = [];
  closed = false;
  private wake: (() => void)[] = [];
  private readonly ws: WebSocket;

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener('message', (m) => {
      if (typeof m.data !== 'string') return;
      let e: ServerEvent;
      try {
        e = JSON.parse(m.data) as ServerEvent;
      } catch {
        return;
      }
      this.log.push({ at: performance.now(), e });
      this.poke();
    });
    ws.addEventListener('close', () => {
      this.closed = true;
      this.poke();
    });
  }

  static async open(url: string, hello: Hello, tries = OPEN_TRIES): Promise<Client> {
    let last: unknown = null;
    for (let i = 0; i < tries; i += 1) {
      if (i > 0) await sleep(OPEN_RETRY_MS);
      try {
        return await Client.openOnce(url, hello);
      } catch (err) {
        last = err;
      }
    }
    throw new Error(`could not open a session at ${url}: ${String(last)}`);
  }

  private static async openOnce(url: string, hello: Hello): Promise<Client> {
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener('open', () => resolve(), { once: true });
      ws.addEventListener('error', () => reject(new Error('refused')), { once: true });
    });
    const c = new Client(ws);
    c.send(hello);
    const ready = await c.waitFor((e) => e.t === 'ready' || e.t === 'error', 0, 10_000);
    if (ready?.e.t !== 'ready') {
      c.close();
      throw new Error(ready ? `error ${(ready.e as { kind: string }).kind}` : 'no ready');
    }
    return c;
  }

  get renewed(): boolean {
    return this.log.some((l) => l.e.t === 'renew');
  }

  send(m: ClientMessage): void {
    if (!this.closed) this.ws.send(JSON.stringify(m));
  }

  sendAudio(bytes: Uint8Array): void {
    if (!this.closed) this.ws.send(bytes);
  }

  close(): void {
    this.closed = true;
    try {
      this.ws.close();
    } catch {
      // already closing
    }
    this.poke();
  }

  /** The first logged event from index `from` on that matches, or null on a timeout, a close, or `quietMs` with no event. */
  async waitFor(match: (e: ServerEvent) => boolean, from: number, timeoutMs: number, quietMs?: number): Promise<Logged | null> {
    const started = performance.now();
    const deadline = started + timeoutMs;
    let seen = from;
    for (;;) {
      for (; seen < this.log.length; seen += 1) if (match(this.log[seen].e)) return this.log[seen];
      const now = performance.now();
      // With no event since `from`, the quiet time counts from the call: a line that is not for Fidget may emit nothing at all.
      const lastAt = this.log.length > from ? this.log[this.log.length - 1].at : started;
      if (this.closed || now >= deadline) return null;
      if (quietMs !== undefined && now - lastAt >= quietMs) return null;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(done, Math.min(deadline - now, quietMs ?? Infinity));
        function done() {
          clearTimeout(timer);
          resolve();
        }
        this.wake.push(done);
      });
    }
  }

  private poke(): void {
    const w = this.wake;
    this.wake = [];
    for (const f of w) f();
  }
}

