// The talk he follows: the heard lines of the last 90 seconds, in either voice, in memory only.
// Nothing of it is ever logged or stored, and the session clears it when it closes and when the wearer goes off the record.

/** Whose voice a line is in: the wearer's, or someone else's. */
export type Voice = 'self' | 'other';

export interface TalkLine { who: Voice; text: string; at: number }

export interface TalkClock { now(): number; set(fn: () => void, ms: number): unknown; clear(h: unknown): void }

export const TALK_KEEP_MS = 90_000;
const SHOWN = 6;

export class Talk {
  private lines: TalkLine[] = [];
  private sweep: unknown = null;   // the timer that lets the oldest line go when its 90 seconds are up

  constructor(private readonly clock: TalkClock) {}

  get size(): number {
    return this.lines.length;
  }

  add(who: Voice, text: string): void {
    this.forget();
    this.lines.push({ who, text, at: this.clock.now() });
    this.arm();
  }

  /** The last six lines, oldest first. */
  recent(): TalkLine[] {
    this.forget();
    return this.lines.slice(-SHOWN).map((l) => ({ ...l }));
  }

  /** Every line still held, oldest first: what a renewal hands the next session. */
  all(): TalkLine[] {
    this.forget();
    return this.lines.map((l) => ({ ...l }));
  }

  /** Takes up the lines the session before held, on this clock, in place of what is held; those whose 90 seconds are up are let go. */
  restore(lines: TalkLine[]): void {
    this.lines = [...lines].sort((a, b) => a.at - b.at).map((l) => ({ ...l }));
    this.forget();
    this.arm();
  }

  /** When the wearer last said something, or null when nothing of theirs is held. */
  lastSelf(): number | null {
    this.forget();
    return this.lines.findLast((l) => l.who === 'self')?.at ?? null;
  }

  /** Lets the newest line of the wearer's with these words go, as a line taken back with "Scratch that." */
  unsay(text: string): void {
    const at = this.lines.findLastIndex((l) => l.who === 'self' && l.text === text.trim());
    if (at < 0) return;
    this.lines.splice(at, 1);
    this.arm();
  }

  /** Lets every line in one voice go, as when another voice may no longer be heard. */
  drop(who: Voice): void {
    this.lines = this.lines.filter((l) => l.who !== who);
    this.arm();
  }

  clear(): void {
    this.lines = [];
    this.disarm();
  }

  private forget(): void {
    const edge = this.clock.now() - TALK_KEEP_MS;
    this.lines = this.lines.filter((l) => l.at > edge);
  }

  private arm(): void {
    this.disarm();
    const oldest = this.lines[0];
    if (!oldest) return;
    this.sweep = this.clock.set(() => {
      this.sweep = null;
      this.forget();
      this.arm();
    }, Math.max(0, oldest.at + TALK_KEEP_MS - this.clock.now()));
  }

  private disarm(): void {
    if (this.sweep === null) return;
    this.clock.clear(this.sweep);
    this.sweep = null;
  }
}
