import { dueList, type Clock } from '../src/clock';

/** A clock that moves only when a test advances it. Due callbacks run in time order, each at its own time. */
export function fakeClock(start = 0): Clock & { advance(ms: number): void } {
  const due = dueList();
  let now = start;
  return {
    now: () => now,
    after(ms, fn) {
      const d = due.add(now + Math.max(0, ms), fn);
      return () => due.remove(d);
    },
    advance(ms) {
      const until = now + ms;
      for (let d = due.take(until); d !== undefined; d = due.take(until)) {
        now = Math.max(now, d.at);
        d.fn();
      }
      now = until;
    },
  };
}
