import { ME, SAMPLE_ARRIVAL, SAMPLE_CHATS, type SampleLine } from './sample-data';
import { InboxError, type Added, type Arrival, type Arrive, type Delivery, type Inbox, type InboxMessage, type InboxPerson, type WatchLife } from './types';

const MINUTE = 60_000;
const REPLY_MS = 5_000;

/** Lower-cases and strips accents, so "Sofía" and "sofia" compare equal. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

interface Wall { y: number; mo: number; d: number; h: number; mi: number }

/** The zone the inbox reads its times in: the wearer's, when the runtime knows it, else UTC. */
function knownZone(zone: string | undefined): string {
  if (zone === undefined) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: zone });
    return zone;
  } catch {
    return 'UTC';
  }
}

/** The wall clock in a zone at an instant. */
function wallAt(ms: number, zone: string): Wall {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(ms);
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

/** Turns a sample line's `dN HH:MM` (that clock time in the wearer's zone) or `mN` into an instant, counted back from `now`. */
function timeOf(when: string, now: Date, zone: string): number {
  const minutes = /^m(\d+)$/.exec(when);
  if (minutes) return now.getTime() - Number(minutes[1]) * MINUTE;
  const day = /^d(\d+) (\d\d):(\d\d)$/.exec(when);
  if (!day) throw new Error(`bad sample time: ${when}`);
  return dayAt(now, Number(day[1]), Number(day[2]), Number(day[3]), zone);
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
 */
export function createSampleInbox(now: () => Date, opts: { arrived?: boolean; added?: Added[]; arrive?: Arrive; zone?: string } = {}): Inbox {
  const made = now();
  const zone = knownZone(opts.zone);
  const chats = new Map<string, Chat>();
  for (const c of SAMPLE_CHATS) {
    const messages = c.lines
      .map((line: SampleLine, i) => ({ line, i, t: timeOf(line[0], made, zone) }))
      .sort((a, b) => a.t - b.t || a.i - b.i)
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
      return { added: gained.map((m) => ({ ...m })), arrived };
    },

    owes() {
      return owed > 0;
    },
  };
}
