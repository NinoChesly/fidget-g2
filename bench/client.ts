// One session with a running Fidget server over its WebSocket: every event it sends is logged with the time it came.

import { randomBytes } from 'node:crypto';
import type { ClientMessage, ServerEvent } from '@fidget/shared';

const OPEN_TRIES = 6;
const OPEN_RETRY_MS = 10_000; // the server lets one address open 60 sessions a minute
const NOTES_WAIT_MS = 10_000; // the longest the wearer's notes may take to come after ready
const ID_BYTES = 18;          // 144 random bits, 24 characters of base64url: the shape of the id the phone makes

export type Hello = Extract<ClientMessage, { t: 'hello' }>;
export interface Logged { at: number; e: ServerEvent }

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A wearer's secret id nobody has used: a session whose hello carries one keeps notes for a wearer with none yet but the sample's. */
export const wearerId = () => randomBytes(ID_BYTES).toString('base64url');

/** The server's word that no more is answered: the day's total for the sample inbox is used up, or the sample is switched off. */
export const isOff = (e: ServerEvent) => e.t === 'error' && e.kind === 'off';

/** The server answered a hello with `off`. Trying again changes nothing, so no session is tried after it. */
export class Off extends Error {
  constructor() {
    super("the server says it is off: the day's total is used up");
    this.name = 'Off';
  }
}

/** A hello that named a wearer got no notes after its ready: the server keeps no memory, or its memory did not answer. */
export class NoNotes extends Error {
  constructor() {
    super('no notes came after ready: the server keeps no memory, or its memory did not answer');
    this.name = 'NoNotes';
  }
}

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

  /**
   * Opens a session, trying again when the server refuses. An `off` and notes that do not come are not tried again. A hello that
   * names a wearer (`me`) is ready only once his notes have come, as the phone has them before a line is said.
   */
  static async open(url: string, hello: Hello, tries = OPEN_TRIES, notesMs = NOTES_WAIT_MS): Promise<Client> {
    let last: unknown = null;
    for (let i = 0; i < tries; i += 1) {
      if (i > 0) await sleep(OPEN_RETRY_MS);
      try {
        return await Client.openOnce(url, hello, notesMs);
      } catch (err) {
        if (err instanceof Off || err instanceof NoNotes) throw err;
        last = err;
      }
    }
    throw new Error(`could not open a session at ${url}: ${String(last)}`);
  }

  private static async openOnce(url: string, hello: Hello, notesMs: number): Promise<Client> {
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
      if (ready && isOff(ready.e)) throw new Off();
      throw new Error(ready ? `error ${(ready.e as { kind: string }).kind}` : 'no ready');
    }
    if (hello.me !== undefined && (await c.waitFor((e) => e.t === 'notes', 0, notesMs)) === null) {
      c.close();
      throw new NoNotes();
    }
    return c;
  }

  get renewed(): boolean {
    return this.log.some((l) => l.e.t === 'renew');
  }

  /** The server said `off` in this session: it answers no more lines. */
  get off(): boolean {
    return this.log.some((l) => isOff(l.e));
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

