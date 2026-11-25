import { ME, SAMPLE_ARRIVAL, SAMPLE_CHATS, type SampleLine } from './sample-data';
import { InboxError, type Arrival, type Delivery, type Inbox, type InboxMessage, type InboxPerson, type WatchLife } from './types';

const DAY = 86_400_000;
const MINUTE = 60_000;
const REPLY_MS = 5_000;

/** Lower-cases and strips accents, so "Sofía" and "sofia" compare equal. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/** Turns a sample line's `dN HH:MM` or `mN` into an instant, counted back from `now`. */
function timeOf(when: string, now: Date): number {
  const minutes = /^m(\d+)$/.exec(when);
  if (minutes) return now.getTime() - Number(minutes[1]) * MINUTE;
  const day = /^d(\d+) (\d\d):(\d\d)$/.exec(when);
  if (!day) throw new Error(`bad sample time: ${when}`);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return today - Number(day[1]) * DAY + Number(day[2]) * 60 * MINUTE + Number(day[3]) * MINUTE;
}

interface Chat { person: Omit<InboxPerson, 'lastAt' | 'unread'>; messages: InboxMessage[]; reply: string }   // messages oldest first

/**
 * An invented inbox for trying Fidget without an account. Sends go nowhere: they are added
 * to this inbox's own copy of the chat and reported as sent. Each call makes a fresh copy,
 * so one session's sends never show in another's.
 * While it is watched it is alive: Mia writes once, and each person answers a send with their own line.
 */
/** `arrived`: Mia's first new message has already come to this lens, on an earlier socket, so it does not come again. */
export function createSampleInbox(now: () => Date, opts: { arrived?: boolean } = {}): Inbox {
  const made = now();
  const chats = new Map<string, Chat>();
  for (const c of SAMPLE_CHATS) {
    const messages = c.lines
      .map((line: SampleLine, i) => ({ line, i, t: timeOf(line[0], made) }))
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
  let counter = 0;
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

  /** Adds a message to the chat, as its newest. */
  function add(c: Chat, message: Omit<InboxMessage, 'at'>): InboxMessage {
    const last = c.messages.at(-1)?.at;
    let at = now().toISOString();
    if (last && at <= last) at = new Date(Date.parse(last) + 1).toISOString();   // stays the newest
    const m = { ...message, at };
    c.messages.push(m);
    return m;
  }

  /** After a wait, the other person of a chat writes a line, while the inbox is still watched. */
  function writeLater(id: string, text: string, ms: number): void {
    const w = watcher;
    if (!w || w.life.signal.aborted) return;
    w.life.after(ms, () => {
      if (w.life.signal.aborted) return;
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
      writeLater(chat, c.reply, REPLY_MS);
      return { id, delivery: { ...sent } };
    },

    async delivery(id) {
      if (!sentIds.has(id)) throw new InboxError('refused');
      return { ...sent };
    },

    watch(on, life) {
      watcher = { on, life };
      if (opts.arrived !== true) writeLater(SAMPLE_ARRIVAL.chat, SAMPLE_ARRIVAL.text, SAMPLE_ARRIVAL.afterMs);
    },
  };
}
