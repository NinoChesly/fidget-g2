// Time for everything that moves on the lens. Every delay is decided by the clock's time,
// and a timer is only a wake-up: a timer that fires late, or a poke() after the page was
// stalled, runs every callback that is already due, in the order they fell due. A script can move the
// clock on (shift), as if that much time had passed: what falls due by then runs at once.

export interface Clock {
  now(): number;
  after(ms: number, fn: () => void): () => void;   // returns a cancel function
}

interface Due { at: number; seq: number; fn: () => void }

function earlier(a: Due, b: Due): boolean {
  return a.at < b.at || (a.at === b.at && a.seq < b.seq);
}

/** Keeps the callbacks sorted by due time, then by the order they were added. */
export function dueList() {
  const list: Due[] = [];
  let seq = 0;
  return {
    add(at: number, fn: () => void): Due {
      const due = { at, seq: seq++, fn };
      let i = list.length;
      while (i > 0 && earlier(due, list[i - 1])) i--;
      list.splice(i, 0, due);
      return due;
    },
    remove(due: Due): void {
      const i = list.indexOf(due);
      if (i >= 0) list.splice(i, 1);
    },
    first(): Due | undefined {
      return list[0];
    },
    /** Takes the earliest callback if it is due by `now`. */
    take(now: number): Due | undefined {
      return list.length > 0 && list[0].at <= now ? list.shift() : undefined;
    },
  };
}

export function createClock(): Clock & { poke(): void; shift(ms: number): void } {
  const due = dueList();
  let ahead = 0;   // how far a script has moved the clock on
  const now = (): number => Date.now() + ahead;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let timerAt = Infinity;

  function arm(): void {
    const next = due.first();
    const at = next === undefined ? Infinity : next.at;
    if (at === timerAt) return;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    timerAt = at;
    if (next !== undefined) timer = setTimeout(wake, Math.max(0, at - now()));
  }

  function wake(): void {
    timer = null;
    timerAt = Infinity;
    poke();
  }

  function poke(): void {
    try {
      for (let d = due.take(now()); d !== undefined; d = due.take(now())) d.fn();
    } finally {
      arm();
    }
  }

  return {
    now,
    after(ms, fn) {
      const d = due.add(now() + Math.max(0, ms), fn);
      arm();
      return () => {
        due.remove(d);
        arm();
      };
    },
    poke,
    shift(ms) {
      ahead += Math.max(0, ms);
      // The timer was set for the old time: it is set again.
      if (timer !== null) clearTimeout(timer);
      timer = null;
      timerAt = Infinity;
      poke();
    },
  };
}
