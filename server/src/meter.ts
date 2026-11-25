// The guard in front of the sample inbox: how often one address may open a session, how many Jev tokens the sample
// inbox may spend in one UTC day, and how many seconds of its audio go to speech to text in one UTC day, from one
// address and from everyone. A plain class, so it is tested in Node; the Durable Object that wraps it keeps the day's totals.

const WINDOW_MS = 60_000;
const SWEEP_ABOVE = 10_000; // addresses held before a full sweep of stale ones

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

  constructor(opts: { opensPerMinute: number; jevPerDay: number; audioPerAddress: number; audioPerDay: number }) {
    this.opensPerMinute = opts.opensPerMinute;
    this.jevPerDay = opts.jevPerDay;
    this.audioPerAddress = opts.audioPerAddress;
    this.audioPerDay = opts.audioPerDay;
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
