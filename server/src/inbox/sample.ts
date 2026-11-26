import { ME, PLANS_TURN_HOUR, SAMPLE_ARRIVAL, SAMPLE_CHATS, type PlannedLine, type SampleLine } from './sample-data';
import { InboxError, type Added, type Arrival, type Arrive, type Delivery, type Inbox, type InboxMessage, type InboxPerson, type Made, type WatchLife } from './types';

const MINUTE = 60_000;
const DAY = 86_400_000;
const REPLY_MS = 5_000;
const SPREAD_GAP = 30 * MINUTE;   // a chat's lines of today end at least this long before now, or are spread over the day so far

/** Lower-cases and strips accents, so "Sofía" and "sofia" compare equal. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

interface Wall { y: number; mo: number; d: number; h: number; mi: number }

const READERS = new Map<string, Intl.DateTimeFormat>();   // one clock reader per zone: making one is the slow part
const READERS_MAX = 64;                                     // the zone comes from the hello, so the readers kept are bounded

/** What reads the wall clock in a zone; it throws for a zone the runtime does not know. */
function reader(zone: string): Intl.DateTimeFormat {
  let r = READERS.get(zone);
  if (!r) {
    r = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    if (READERS.size >= READERS_MAX) READERS.clear();
    READERS.set(zone, r);
  }
  return r;
}

/** The zone the inbox reads its times in: the wearer's, when the runtime knows it, else UTC. */
function knownZone(zone: string | undefined): string {
  if (zone === undefined) return 'UTC';
  try {
    reader(zone);
    return zone;
  } catch {
    return 'UTC';
  }
}

/** The wall clock in a zone at an instant. */
function wallAt(ms: number, zone: string): Wall {
  const parts = reader(zone).formatToParts(ms);
  const n = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { y: n('year'), mo: n('month'), d: n('day'), h: n('hour') % 24, mi: n('minute') };
}

/** The zone's offset from UTC at an instant, in ms. */
function offsetAt(ms: number, zone: string): number {
  const w = wallAt(ms, zone);
  return Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi) - Math.floor(ms / MINUTE) * MINUTE;
}

/** The instant a wall time in a zone stands for. */
function instantOf(w: Wall, zone: string): number {
  const guess = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi);
  return guess - offsetAt(guess - offsetAt(guess, zone), zone);
}

/** The wall clock at HH:MM on the day `back` days before the day of `now`, in the zone. */
function dayAt(now: Date, back: number, h: number, mi: number, zone: string): number {
  const today = wallAt(now.getTime(), zone);
  const day = new Date(Date.UTC(today.y, today.mo - 1, today.d - back));
  return instantOf({ y: day.getUTCFullYear(), mo: day.getUTCMonth() + 1, d: day.getUTCDate(), h, mi }, zone);
}

/**
 * Turns a sample line's `dN HH:MM` or `t HH:MM` (that clock time in the wearer's zone, N days back or today) or `mN` into an
 * instant, counted back from `now`. A line of today is placed at its clock time here, before it is spread (see spread).
 */
function timeOf(when: string, now: Date, zone: string): number {
  const minutes = /^m(\d+)$/.exec(when);
  if (minutes) return now.getTime() - Number(minutes[1]) * MINUTE;
  const today = /^t (\d\d):(\d\d)$/.exec(when);
  if (today) return dayAt(now, 0, Number(today[1]), Number(today[2]), zone);
  const day = /^d(\d+) (\d\d):(\d\d)$/.exec(when);
  if (!day) throw new Error(`bad sample time: ${when}`);
  return dayAt(now, Number(day[1]), Number(day[2]), Number(day[3]), zone);
}

/** The wearer's day a line's time falls on, as days after today (-1: yesterday). */
function dayOf(when: string, now: Date, zone: string): number {
  const a = wallAt(timeOf(when, now, zone), zone);
  const b = wallAt(now.getTime(), zone);
  return Math.round((Date.UTC(a.y, a.mo - 1, a.d) - Date.UTC(b.y, b.mo - 1, b.d)) / DAY);
}

/** The day the day's plans fall on, as days after today: today before PLANS_TURN_HOUR on the wearer's clock, tomorrow from then. */
function plansDay(now: Date, zone: string): number {
  return wallAt(now.getTime(), zone).h < PLANS_TURN_HOUR ? 0 : 1;
}

/** The line a chat's entry stands for: itself, or the form of a planned line written for the day its plans fall on. */
function lineOf(entry: SampleLine | PlannedLine, now: Date, zone: string): SampleLine {
  if (!('plan' in entry)) return entry;
  const plans = plansDay(now, zone);
  return entry.plan.find(([days, line]) => plans - dayOf(line[0], now, zone) === days)?.[1] ?? entry.plan[0][1];
}

/**
 * A chat's lines of today, at their clock times, when the last of them is at least SPREAD_GAP before now. Earlier in the day
 * they are spread over the part of it already gone, in their order, so each is still today and before now.
 */
function spread(times: number[], today: boolean[], now: Date, zone: string): number[] {
  const of = times.filter((_, i) => today[i]);
  if (of.length === 0) return times;
  const end = Math.max(...of) + SPREAD_GAP;
  if (end <= now.getTime()) return times;
  const midnight = dayAt(now, 0, 0, 0, zone);
  const share = (now.getTime() - midnight) / (end - midnight);
  return times.map((t, i) => (today[i] ? midnight + Math.floor((t - midnight) * share) : t));
}

interface Chat { person: Omit<InboxPerson, 'lastAt' | 'unread'>; messages: InboxMessage[]; reply: string }   // messages oldest first

/**
 * An invented inbox for trying Fidget without an account. Sends go nowhere: they are added
 * to this inbox's own copy of the chat and reported as sent. Each call makes a fresh copy,
 * so one session's sends never show in another's.
 * While it is watched it is alive: Mia writes once, and each person answers a send with their own line.
 */
/**
 * `arrived`: Mia's first new message has already come to this lens, on an earlier socket, so it does not come again.
 * `added`: the messages a session before gained, handed over at its renewal: they are the newest of their chats, answered by nobody.
 * `arrive`: one more new message, asked for on hello by a script or the bench: from that chat, that long after the watch starts.
 * `zone`: the wearer's zone, from the hello: a line's day and clock time are the wearer's (UTC when left out or not a zone).
 * `made`: when, and in which zone, the sample of the session before was made, handed over at its renewal. This one is made
 *   at that instant in that zone, never after now, so it holds the very same messages: a renewal changes neither the words
 *   nor the time of any of them, whatever the hour by then.
 */
export function createSampleInbox(now: () => Date, opts: { arrived?: boolean; added?: Added[]; arrive?: Arrive; zone?: string; made?: Made } = {}): Inbox {
  const fresh = now().getTime();
  const made = new Date(opts.made && Number.isFinite(opts.made.at) ? Math.min(opts.made.at, fresh) : fresh);
  const zone = knownZone(opts.made?.zone ?? opts.zone);
  const chats = new Map<string, Chat>();
  for (const c of SAMPLE_CHATS) {
    const lines = c.lines.map((entry) => lineOf(entry, made, zone));
    const times = spread(lines.map((line) => timeOf(line[0], made, zone)), lines.map((line) => line[0].startsWith('t ')), made, zone);
    const order = lines.map((line, i) => ({ line, i, t: times[i] })).sort((a, b) => a.t - b.t || a.i - b.i);
    for (let k = 1; k < order.length; k += 1) if (order[k].t <= order[k - 1].t) order[k].t = order[k - 1].t + 1;   // never two at one time
    const messages = order
      .map(({ line, t }, n): InboxMessage => ({
        id: `${c.chat}_${n + 1}`,
        mine: line[1] === 'me',
        from: line[1] === 'me' ? ME : c.name,
        text: line[2],
        at: new Date(t).toISOString(),
      }));
    chats.set(c.chat, { person: { name: c.name, network: c.network, chat: c.chat }, messages, reply: c.reply });
  }

  const sentByKey = new Map<string, string>();   // idempotency key -> message id
  const sentIds = new Set<string>();
  const gained: Added[] = [];                      // in the order they were added
  let counter = 0;
  let owed = 0;                                    // replies to sends still to come
  let arrived = opts.arrived === true;
  let watcher: { on: (a: Arrival) => void; life: WatchLife } | null = null;

  function chatOf(id: string): Chat {
    const chat = chats.get(id);
    if (!chat) throw new InboxError('refused');
    return chat;
  }

  /** How many messages the other person wrote after the wearer's last one. */
  function unread(messages: InboxMessage[]): number {
    const mine = messages.findLastIndex((m) => m.mine);
    return messages.slice(mine + 1).length;
  }

  function recent(): InboxPerson[] {
    return [...chats.values()]
      .map((c) => ({ ...c.person, lastAt: c.messages.at(-1)?.at ?? null, unread: unread(c.messages) }))
      .sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));
  }

  /** Adds a message to the chat, as its newest, at `when` or now. */
  function add(c: Chat, message: Omit<InboxMessage, 'at'>, when = now().getTime()): InboxMessage {
    const last = c.messages.at(-1)?.at;
    let at = new Date(when).toISOString();
    if (last && at <= last) at = new Date(Date.parse(last) + 1).toISOString();   // stays the newest
    const m = { ...message, at };
    c.messages.push(m);
    gained.push({ chat: c.person.chat, mine: m.mine, text: m.text, at: Date.parse(at) });
    return m;
  }

  // What a session before gained comes first, only into chats this inbox has.
  for (const a of [...(opts.added ?? [])].sort((x, y) => x.at - y.at)) {
    const c = chats.get(a.chat);
    if (!c || !a.text.trim()) continue;
    add(c, { id: `${a.chat}_kept_${++counter}`, mine: a.mine, from: a.mine ? ME : c.person.name, text: a.text }, a.at);
  }

  /**
   * After a wait, the other person of a chat writes a line, while the inbox is still watched. reply: it answers a send; first:
   * Mia's own first new message; asked: one more asked for on hello.
   */
  function writeLater(id: string, text: string, ms: number, why: 'reply' | 'first' | 'asked'): void {
    const w = watcher;
    if (!w || w.life.signal.aborted) return;
    const reply = why === 'reply';
    if (reply) owed += 1;
    w.life.after(ms, () => {
      if (reply) owed -= 1;
      if (w.life.signal.aborted) return;
      if (why === 'first') arrived = true;
      const c = chatOf(id);
      const message = add(c, { id: `sample_in_${++counter}`, mine: false, from: c.person.name, text });
      const person = recent().find((p) => p.chat === id)!;
      w.on({ person, message: { ...message } });
    });
  }

  const sent: Delivery = { status: 'sent', certain: true };

  return {
    sample: true,

    async people(query) {
      const q = fold(query);
      if (!q) return [];
      return recent().filter((p) => {
        const name = fold(p.name);
        return name.startsWith(q) || name.split(/\s+/).some((word) => word.startsWith(q));
      });
    },

    async recent(limit) {
      return recent().slice(0, Math.max(0, Math.floor(limit)));
    },

    async names() {
      return recent().map((p) => p.name);
    },

    async messages(chat, limit, before) {
      const all = chatOf(chat).messages;
      const take = Math.max(0, Math.min(Math.floor(limit), 100));
      const older = before === undefined ? all : all.filter((m) => m.at < before);
      return older.slice(Math.max(0, older.length - take)).reverse().map((m) => ({ ...m }));
    },

    async send(chat, text, key) {
      const c = chatOf(chat);
      const again = sentByKey.get(key);
      if (again) return { id: again, delivery: { ...sent } };
      if (!text.trim()) throw new InboxError('refused');
      const id = `sample_sent_${++counter}`;
      add(c, { id, mine: true, from: ME, text });
      sentByKey.set(key, id);
      sentIds.add(id);
      writeLater(chat, c.reply, REPLY_MS, 'reply');
      return { id, delivery: { ...sent } };
    },

    async delivery(id) {
      if (!sentIds.has(id)) throw new InboxError('refused');
      return { ...sent };
    },

    watch(on, life) {
      watcher = { on, life };
      if (!arrived) writeLater(SAMPLE_ARRIVAL.chat, SAMPLE_ARRIVAL.text, SAMPLE_ARRIVAL.afterMs, 'first');
      const asked = opts.arrive;
      if (asked && chats.has(asked.chat)) writeLater(asked.chat, asked.text, asked.afterMs, 'asked');
    },

    handover() {
      return { added: gained.map((m) => ({ ...m })), arrived, made: { at: made.getTime(), zone } };
    },

    owes() {
      return owed > 0;
    },
  };
}
