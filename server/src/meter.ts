// The guard in front of the sample inbox: how often one address may open a session and how many it may hold open, how
// many Jev tokens the sample inbox may spend in one UTC day, how many tokens its writer (Claude) may spend in one UTC day,
// and how many seconds of its audio go to speech to text in one UTC day, from one address and from everyone. An IPv6
// address counts by its /64. A plain class, so it is tested in Node; the Durable Object that wraps it keeps the day's
// totals, and what each address used in memory only. Beside it, two bounds on every socket, in either mode: its text
// frames a minute, and its close once its session's renewal has had its time.

import type { WriterUse } from './usage';
import type { StreamLike } from './writer/claude';

const WINDOW_MS = 60_000;
const SWEEP_ABOVE = 10_000; // addresses held before a full sweep of stale ones
// A session asks to be renewed at two hours of age: a place held three hours is one whose close never came.
export const PLACE_LIFE_MS = 3 * 3_600_000;

/** What the sample inbox spends in a day: Jev tokens, seconds of audio, and the writer's tokens. */
export type Spend = 'jev' | 'audio' | 'claude';

/**
 * The key an address is counted under. An IPv6 address counts by its first 64 bits, the block one connection is commonly
 * given whole, so moving inside it gains nothing. An IPv4 address counts as itself, also when written inside IPv6
 * (::ffff:1.2.3.4); anything that is no address, as it is written.
 */
export function addressKey(address: string): string {
  const a = address.trim().toLowerCase().replace(/%.*$/, '');   // a zone index names the machine's own interface
  if (!a.includes(':')) return a;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(a);
  if (mapped) return mapped[1];
  const halves = a.split('::');
  if (halves.length > 2) return a;
  const head = halves[0] === '' ? [] : halves[0].split(':');
  const tail = halves.length === 2 && halves[1] !== '' ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return a;
  const all = [...head, ...Array.from({ length: halves.length === 2 ? missing : 0 }, () => '0'), ...tail];
  if (!all.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return a;
  return `${all.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

/**
 * Whether an address is this machine's own: under wrangler dev every session comes from 127.0.0.1, and 'local' stands for
 * none at all (on Cloudflare every request has one). The only address there, it takes no share of the day: the day's
 * totals hold alone.
 */
export function onThisMachine(address: string): boolean {
  const a = address.trim().toLowerCase();
  return a === 'local' || a === '::1' || /^(?:::ffff:)?127(?:\.\d{1,3}){3}$/.test(a);
}

/** The key an address's share of the day is counted under; none for this machine's own. */
function shareKey(address: string): string | null {
  return onThisMachine(address) ? null : addressKey(address);
}

/** One kind of spending in one UTC day: the total, and each address's share of it, by key (none for null). A new day starts both at 0. */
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

  /** Allowed while both the key's share and the day's total stay within their caps. */
  add(key: string | null, amount: number, day: string): { allowed: boolean; total: number } {
    if (day !== this.day) this.restore(day, 0);
    const n = Math.max(0, amount);
    this.total += n;
    if (key === null) return { allowed: this.total <= this.perDay, total: this.total };
    const mine = this.share(key) + n;
    this.by.set(key, mine);
    return { allowed: mine <= this.perAddress && this.total <= this.perDay, total: this.total };
  }

  private share(key: string | null): number {
    return key === null ? 0 : this.by.get(key) ?? 0;
  }

  /** Whether nothing is left today for this key: the day's total or the key's share is at its cap. */
  spent(key: string | null, day: string): boolean {
    return day === this.day && (this.total >= this.perDay || (key !== null && this.share(key) >= this.perAddress));
  }
}

export class MeterCore {
  private readonly opensPerMinute: number;
  private readonly sessionsPerAddress: number;
  private readonly opens = new Map<string, number[]>();
  private readonly places = new Map<string, { key: string; at: number }>();   // the sessions let open, by ticket, in memory only
  private readonly tallies: Record<Spend, Tally>;

  /** A cap left out is no cap. */
  constructor(opts: {
    opensPerMinute: number; jevPerDay: number; audioPerAddress: number; audioPerDay: number;
    sessionsPerAddress?: number; jevPerAddress?: number; claudePerDay?: number; claudePerAddress?: number;
  }) {
    this.opensPerMinute = opts.opensPerMinute;
    this.sessionsPerAddress = opts.sessionsPerAddress ?? Infinity;
    this.tallies = {
      jev: new Tally(opts.jevPerDay, opts.jevPerAddress ?? Infinity),
      audio: new Tally(opts.audioPerDay, opts.audioPerAddress),
      claude: new Tally(opts.claudePerDay ?? Infinity, opts.claudePerAddress ?? Infinity),
    };
  }

  /**
   * False once an address opened more than opensPerMinute sessions in the last 60 s, or, for an open with a ticket, while it
   * holds sessionsPerAddress open: such an open holds its place until closed() with the same ticket. A refused open is not counted.
   */
  open(address: string, nowMs: number, ticket?: string): boolean {
    if (this.opens.size > SWEEP_ABOVE) this.sweep(nowMs);
    const key = addressKey(address);
    const recent = (this.opens.get(key) ?? []).filter((at) => at > nowMs - WINDOW_MS);
    this.opens.set(key, recent);
    if (recent.length >= this.opensPerMinute) return false;
    if (ticket !== undefined) {
      if (this.held(key, nowMs) >= this.sessionsPerAddress) return false;
      this.places.set(ticket, { key, at: nowMs });
    }
    recent.push(nowMs);
    return true;
  }

  /** The session let open under this ticket has closed: its place is free. */
  closed(ticket: string): void {
    this.places.delete(ticket);
  }

  /** The sessions an address holds open; a place held past PLACE_LIFE_MS is let go. */
  private held(key: string, nowMs: number): number {
    let n = 0;
    for (const [ticket, place] of this.places) {
      if (nowMs - place.at > PLACE_LIFE_MS) this.places.delete(ticket);
      else if (place.key === key) n += 1;
    }
    return n;
  }

  /** What storage held of the day's Jev tokens when the object woke. */
  restore(day: string, total: number): void {
    this.tallies.jev.restore(day, total);
  }

  /** Adds what an address spent of a kind today; a new day starts at 0. Allowed while both the address's and the day's totals stay within their caps. */
  add(spend: Spend, address: string, amount: number, day: string): { allowed: boolean; total: number } {
    return this.tallies[spend].add(shareKey(address), amount, day);
  }

  /** Adds the sample inbox's Jev tokens for an address. Allowed while both the address's and the day's totals stay within their caps. */
  jev(address: string, tokens: number, day: string): { allowed: boolean; total: number } {
    return this.add('jev', address, tokens, day);
  }

  /** What storage held of the day's audio when the object woke. */
  restoreAudio(day: string, total: number): void {
    this.tallies.audio.restore(day, total);
  }

  /** Adds seconds of the sample inbox's audio from an address; a new day starts at 0. Allowed while both the address's and the day's totals stay within their caps. */
  audio(address: string, secs: number, day: string): { allowed: boolean; total: number } {
    return this.add('audio', address, secs, day);
  }

  /** What storage held of the day's writer tokens when the object woke. */
  restoreClaude(day: string, total: number): void {
    this.tallies.claude.restore(day, total);
  }

  /** Adds the writer's tokens spent for an address (see `counted`). Allowed while both the address's and the day's totals stay within their caps. */
  claude(address: string, tokens: number, day: string): { allowed: boolean; total: number } {
    return this.add('claude', address, tokens, day);
  }

  /** Whether the sample inbox's day is spent for this address: any day's total, or any of the address's shares, at its cap. */
  spent(address: string, day: string): boolean {
    const key = shareKey(address);
    return Object.values(this.tallies).some((t) => t.spent(key, day));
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
 * One socket's bound on the text frames it takes: at most perMinute in any 60 s, far above what a lens sends; the rest are
 * dropped. A frame that only names whose voice the audio after it is in is never counted nor dropped: without it, another
 * person's words would be heard as the wearer's.
 */
export class FrameGate {
  private readonly times: number[] = [];

  constructor(private readonly perMinute: number) {}

  allow(raw: string, nowMs: number): boolean {
    if (namesVoice(raw)) return true;
    while (this.times.length > 0 && this.times[0] <= nowMs - WINDOW_MS) this.times.shift();
    if (this.times.length >= this.perMinute) return false;
    this.times.push(nowMs);
    return true;
  }
}

/**
 * One socket's bound on the sound it sends: a bucket of bytes that fills at bytesPerSec up to burstSecs of it, and starts
 * full. A binary frame larger than what the bucket holds is dropped whole. Sound at real time (32,000 bytes a second, 16 kHz
 * 16-bit mono) never meets it; a lens that sends a few seconds late in one go fits in the burst.
 */
export class SoundGate {
  private readonly cap: number;
  private bytes: number;
  private at: number | null = null;

  constructor(private readonly bytesPerSec: number, burstSecs: number) {
    this.cap = bytesPerSec * burstSecs;
    this.bytes = this.cap;
  }

  allow(size: number, nowMs: number): boolean {
    if (this.at !== null) this.bytes = Math.min(this.cap, this.bytes + ((nowMs - this.at) * this.bytesPerSec) / 1000);
    this.at = nowMs;
    if (size > this.bytes) return false;
    this.bytes -= size;
    return true;
  }
}

const VOICE_FRAME_MAX = 64;   // {"t":"voice","who":"other"} and a little room

function namesVoice(raw: string): boolean {
  if (raw.length > VOICE_FRAME_MAX) return false;
  try {
    return (JSON.parse(raw) as { t?: unknown } | null)?.t === 'voice';
  } catch {
    return false;
  }
}

/**
 * Closes a socket a while after its session asked to be renewed. By then the lens has its new socket and has let this one go,
 * so only a client that never renews still holds it. Nothing is refused meanwhile: a line said in that time still lands.
 */
export class RenewGrace {
  private timer: unknown = null;

  constructor(
    private readonly ms: number,
    private readonly timers: { set: (fn: () => void, ms: number) => unknown; clear: (h: unknown) => void },
    private readonly close: () => void,
  ) {}

  /** An event the session sent: the first renew starts the grace. */
  saw(e: { t: string }): void {
    if (e.t !== 'renew' || this.timer !== null) return;
    this.timer = this.timers.set(() => this.close(), this.ms);
  }

  /** The socket ended before the grace did. */
  end(): void {
    if (this.timer !== null) this.timers.clear(this.timer);
  }
}

/**
 * One session's way of asking the meter about a daily cap (Jev tokens, the writer's tokens, or seconds of audio). A meter
 * call that fails once or twice reads as allowed, so a hiccup does not end a demo; from the third failure in a row it reads
 * as refused, so a broken meter cannot leave the owner's keys without a cap.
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
 * OUTPUT_WEIGHT each. A stream stopped early tells what had been reported by then. Nothing here waits for anything. Beside that
 * one number it tells the same request's tokens as the provider counts them, each kind by itself, for a server that keeps its usage.
 */
export function counted(stream: StreamLike, tell: (tokens: number, use: WriterUse) => void): StreamLike {
  let input = 0;
  let output = 0;
  let fresh = 0;        // input read fresh, neither from the cache nor written to it
  let cacheRead = 0;
  let cacheWrite = 0;
  let told = false;
  const read = (ev: unknown): void => {
    const e = ev as { type?: unknown; message?: { usage?: UsageLike }; usage?: UsageLike };
    const u = e.type === 'message_start' ? e.message?.usage : e.type === 'message_delta' ? e.usage : undefined;
    if (!u) return;
    // The counts that come later are running totals of the whole request.
    input = Math.max(input, count(u.input_tokens) + count(u.cache_creation_input_tokens) + count(u.cache_read_input_tokens));
    output = Math.max(output, count(u.output_tokens));
    fresh = Math.max(fresh, count(u.input_tokens));
    cacheRead = Math.max(cacheRead, count(u.cache_read_input_tokens));
    cacheWrite = Math.max(cacheWrite, count(u.cache_creation_input_tokens));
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
          tell(input + OUTPUT_WEIGHT * output, { input: fresh, output, cacheRead, cacheWrite });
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
