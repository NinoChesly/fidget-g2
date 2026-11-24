// The guard in front of the sample inbox: how often one address may open a session,
// and how many Jev tokens the sample inbox may spend in one UTC day.
// A plain class, so it is tested in Node; the Durable Object that wraps it keeps the day's total.

const WINDOW_MS = 60_000;
const SWEEP_ABOVE = 10_000; // addresses held before a full sweep of stale ones

export class MeterCore {
  private readonly opensPerMinute: number;
  private readonly jevPerDay: number;
  private readonly opens = new Map<string, number[]>();
  private day = '';
  private total = 0;

  constructor(opts: { opensPerMinute: number; jevPerDay: number }) {
    this.opensPerMinute = opts.opensPerMinute;
    this.jevPerDay = opts.jevPerDay;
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

  private sweep(nowMs: number): void {
    for (const [address, times] of this.opens) {
      const recent = times.filter((at) => at > nowMs - WINDOW_MS);
      if (recent.length === 0) this.opens.delete(address);
      else this.opens.set(address, recent);
    }
  }
}
