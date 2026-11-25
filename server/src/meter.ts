// The guard in front of the sample inbox: how often one address may open a session, how many Jev tokens the sample
// inbox may spend in one UTC day, how many tokens its writer (Claude) may spend in one UTC day, and how many seconds of
// its audio go to speech to text in one UTC day, from one address and from everyone. A plain class, so it is tested in
// Node; the Durable Object that wraps it keeps the day's totals.

import type { StreamLike } from './writer/claude';

const WINDOW_MS = 60_000;
const SWEEP_ABOVE = 10_000; // addresses held before a full sweep of stale ones

/** One kind of spending in one UTC day: the total, and each address's share of it. A new day starts both at 0. */
class Tally {
  private day = '';
  private total = 0;
  private readonly by = new Map<string, number>();

  constructor(private readonly perDay: number, private readonly perAddress: number) {}

  restore(day: string, total: number): void {
    this.day = day;
    this.total = total;
    this.by.clear();
  }

  /** Allowed while both the address's share and the day's total stay within their caps. */
  add(address: string, amount: number, day: string): { allowed: boolean; total: number } {
    if (day !== this.day) this.restore(day, 0);
    const n = Math.max(0, amount);
    const mine = (this.by.get(address) ?? 0) + n;
    this.by.set(address, mine);
    this.total += n;
    return { allowed: mine <= this.perAddress && this.total <= this.perDay, total: this.total };
  }
}

export class MeterCore {
  private readonly opensPerMinute: number;
  private readonly jevPerDay: number;
  private readonly audioPerAddress: number;
  private readonly audioPerDay: number;
  private readonly opens = new Map<string, number[]>();
  private day = '';
  private total = 0;
  private audioDay = '';
  private audioTotal = 0;
  private readonly audioBy = new Map<string, number>();   // the day's seconds by address, in memory only
  private readonly claudeTally: Tally;                     // the writer's tokens; the shares by address in memory only

  /** A cap left out is no cap. */
  constructor(opts: { opensPerMinute: number; jevPerDay: number; audioPerAddress: number; audioPerDay: number; claudePerDay?: number; claudePerAddress?: number }) {
    this.opensPerMinute = opts.opensPerMinute;
    this.jevPerDay = opts.jevPerDay;
    this.audioPerAddress = opts.audioPerAddress;
    this.audioPerDay = opts.audioPerDay;
    this.claudeTally = new Tally(opts.claudePerDay ?? Infinity, opts.claudePerAddress ?? Infinity);
  }

  /** False once an address opened more than opensPerMinute sessions in the last 60 s. A refused open is not counted. */
  open(address: string, nowMs: number): boolean {
    if (this.opens.size > SWEEP_ABOVE) this.sweep(nowMs);
    const recent = (this.opens.get(address) ?? []).filter((at) => at > nowMs - WINDOW_MS);
    if (recent.length >= this.opensPerMinute) {
      this.opens.set(address, recent);
      return false;
    }
    recent.push(nowMs);
    this.opens.set(address, recent);
    return true;
  }

  /** What storage held when the object woke. */
  restore(day: string, total: number): void {
    this.day = day;
    this.total = total;
  }

  /** Adds to the day's total; a new day starts at 0. Allowed while the total stays within the cap. */
  jev(tokens: number, day: string): { allowed: boolean; total: number } {
    if (day !== this.day) {
      this.day = day;
      this.total = 0;
    }
    this.total += Math.max(0, tokens);
    return { allowed: this.total <= this.jevPerDay, total: this.total };
  }

  /** What storage held of the day's audio when the object woke. */
  restoreAudio(day: string, total: number): void {
    this.audioDay = day;
    this.audioTotal = total;
    this.audioBy.clear();
  }

  /** Adds seconds of the sample inbox's audio from an address; a new day starts at 0. Allowed while both the address's and the day's totals stay within their caps. */
  audio(address: string, secs: number, day: string): { allowed: boolean; total: number } {
    if (day !== this.audioDay) this.restoreAudio(day, 0);
    const n = Math.max(0, secs);
    const mine = (this.audioBy.get(address) ?? 0) + n;
    this.audioBy.set(address, mine);
    this.audioTotal += n;
    return { allowed: mine <= this.audioPerAddress && this.audioTotal <= this.audioPerDay, total: this.audioTotal };
  }

  /** What storage held of the day's writer tokens when the object woke. */
  restoreClaude(day: string, total: number): void {
    this.claudeTally.restore(day, total);
  }

  /** Adds the writer's tokens spent for an address (see `counted`). Allowed while both the address's and the day's totals stay within their caps. */
  claude(address: string, tokens: number, day: string): { allowed: boolean; total: number } {
    return this.claudeTally.add(address, tokens, day);
  }

  private sweep(nowMs: number): void {
    for (const [address, times] of this.opens) {
      const recent = times.filter((at) => at > nowMs - WINDOW_MS);
      if (recent.length === 0) this.opens.delete(address);
      else this.opens.set(address, recent);
    }
  }
}

/**
 * One session's way of asking the meter about a daily cap (Jev tokens, or seconds of audio). A meter call that fails
 * once or twice reads as allowed, so a hiccup does not end a demo; from the third failure in a row it reads as refused,
 * so a broken meter cannot leave the owner's keys without a cap.
 */
export function guardedCap(ask: (amount: number) => Promise<boolean>, failuresAllowed = 2): (amount: number) => Promise<boolean> {
  let failures = 0;
  return async (amount) => {
    try {
      const allowed = await ask(amount);
      failures = 0;
      return allowed;
    } catch {
      failures += 1;
      return failures <= failuresAllowed;
    }
  };
}

/** An output token of the writer's is priced five times an input token, so it counts as five. */
export const OUTPUT_WEIGHT = 5;

interface UsageLike { input_tokens?: number | null; output_tokens?: number | null; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null }

const count = (n: number | null | undefined): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);

/**
 * The writer's stream as it was, that tells once, when it is over (written out, stopped or failed), what it spent: its input
 * tokens as the API reports them when the message starts, and its output tokens as reported when it ends, counted as
 * OUTPUT_WEIGHT each. A stream stopped early tells what had been reported by then. Nothing here waits for anything.
 */
export function counted(stream: StreamLike, tell: (tokens: number) => void): StreamLike {
  let input = 0;
  let output = 0;
  let told = false;
  const read = (ev: unknown): void => {
    const e = ev as { type?: unknown; message?: { usage?: UsageLike }; usage?: UsageLike };
    const u = e.type === 'message_start' ? e.message?.usage : e.type === 'message_delta' ? e.usage : undefined;
    if (!u) return;
    // The counts that come later are running totals of the whole request.
    input = Math.max(input, count(u.input_tokens) + count(u.cache_creation_input_tokens) + count(u.cache_read_input_tokens));
    output = Math.max(output, count(u.output_tokens));
  };
  return {
    async *[Symbol.asyncIterator]() {
      try {
        for await (const ev of stream) {
          read(ev);
          yield ev;
        }
      } finally {
        if (!told) {
          told = true;
          tell(input + OUTPUT_WEIGHT * output);
        }
      }
    },
    finalMessage: () => stream.finalMessage(),
  };
}

/** A request that is not sent: its stream fails at once, as a stopped one does. */
export function unsent(): StreamLike {
  return {
    async *[Symbol.asyncIterator]() {
      throw new Error('not sent');
    },
    finalMessage: () => Promise.reject(new Error('not sent')),
  };
}
