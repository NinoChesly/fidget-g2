// When a spoken time falls, worked out on the bench's own, from the brief's rules and the time a line was said, in a zone.
// The server's writer works it out on its own, and the two are compared to the hour.

/** A time as said: in days at an hour, a weekday (the coming one, today counting, or next week's), later today, in minutes, or a clock hour. */
export type Due =
  | { days: number; hour: number }
  | { weekday: number; hour: number; next?: true }    // 1 Monday ... 7 Sunday, today counting (an hour from now once its hour has passed); next: the one in next week (weeks start on Monday)
  | { today: number }                                 // a part of today at this hour; an hour from now once it has passed
  | { inMinutes: number }
  | { clock: number };                                // an hour said with no am or pm: the next time it comes round, morning or evening

interface Wall { y: number; mo: number; d: number; h: number; mi: number; wd: number }

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function wallAt(ms: number, zone: string): Wall {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23',
  }).formatToParts(ms);
  const v = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? '';
  return { y: Number(v('year')), mo: Number(v('month')), d: Number(v('day')), h: Number(v('hour')) % 24, mi: Number(v('minute')), wd: WEEKDAYS.indexOf(v('weekday')) + 1 };
}

/** The instant of a wall time in the zone, `days` after the day of `w`. */
function at(w: Wall, days: number, hour: number, zone: string): number {
  const guess = Date.UTC(w.y, w.mo - 1, w.d + days, hour, 0);
  let t = guess;
  for (let i = 0; i < 2; i += 1) {
    const x = wallAt(t, zone);
    const asUtc = Date.UTC(x.y, x.mo - 1, x.d, x.h, x.mi);
    t = guess - (asUtc - Math.floor(t / 60_000) * 60_000);
  }
  return t;
}

/** The instant a time said at `said` stands for. */
export function dueAt(due: Due, said: number, zone: string): number {
  const w = wallAt(said, zone);
  if ('inMinutes' in due) return said + due.inMinutes * 60_000;
  if ('days' in due) return at(w, due.days, due.hour, zone);
  if ('today' in due) {
    const t = at(w, 0, due.today, zone);
    return t > said ? t : said + 60 * 60_000;
  }
  if ('clock' in due) {
    for (const [days, hour] of [[0, due.clock], [0, due.clock + 12], [1, due.clock], [1, due.clock + 12]]) {
      if (hour > 23) continue;
      const t = at(w, days, hour, zone);
      if (t > said) return t;
    }
    return at(w, 1, due.clock, zone);
  }
  let ahead = (due.weekday - w.wd + 7) % 7;
  if (due.next) ahead = 7 - (w.wd - 1) + (due.weekday - 1);   // the day of next week
  const t = at(w, ahead, due.hour, zone);
  // A weekday that is today, said once its hour has passed, is a part of today that has passed: an hour from now.
  return ahead === 0 && t <= said ? said + 60 * 60_000 : t;
}

/** Whether a due time the server gave is right to the hour: within an hour of the one worked out here. */
export function rightToTheHour(got: string | null, due: Due | null, said: number, zone: string): boolean {
  if (due === null || got === null) return due === null && got === null;
  const t = Date.parse(got);
  return Number.isFinite(t) && Math.abs(t - dueAt(due, said, zone)) < 60 * 60_000;
}
