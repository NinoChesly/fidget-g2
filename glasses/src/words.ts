// Names and times, in the words the lens uses.

import type { Person } from '@fidget/shared';

// Each network as its brand writes it; any other id is only capitalised ('telegram' → 'Telegram').
const NETWORKS: Record<string, string> = {
  twitter: 'X',
  gmessages: 'Messages',
  googlechat: 'Google Chat',
  whatsapp: 'WhatsApp',
  imessage: 'iMessage',
  linkedin: 'LinkedIn',
  line: 'LINE',
  tiktok: 'TikTok',
  wechat: 'WeChat',
  grokbot: 'Grok Bot',
  chatgptdots: 'OpenAI Dots',
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_MS = 86_400_000;

/** 'Mia Korhonen' → 'Mia'. A name whose first word has no letter (a number saved as the name) stays whole. */
export function firstName(name: string): string {
  const words = name.trim().split(/\s+/);
  return /\p{L}/u.test(words[0] ?? '') ? words[0] : words.join(' ');
}

/** How the lens names a chat: its first name, or its whole name when another chat matches it too. */
export function calledBy(person: Person): string {
  return person.others > 0 ? person.name.replace(/\s+/g, ' ').trim() : firstName(person.name);
}

/** A network id as the wearer knows it: 'telegram' → 'Telegram', 'twitter' → 'X'. */
export function networkName(id: string): string {
  return NETWORKS[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
}

interface Parts { year: number; month: number; day: number; weekday: string; time: string }

const formats = new Map<string, Intl.DateTimeFormat>();

function format(zone: string): Intl.DateTimeFormat {
  let f = formats.get(zone);
  if (f === undefined) {
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
    formats.set(zone, f);
  }
  return f;
}

function partsOf(date: Date, zone: string): Parts {
  const p: Record<string, string> = {};
  for (const { type, value } of format(zone).formatToParts(date)) p[type] = value;
  return { year: Number(p.year), month: Number(p.month), day: Number(p.day), weekday: p.weekday ?? '', time: `${p.hour}:${p.minute}` };
}

function dateOf(iso: string): Date | null {
  const d = new Date(iso);
  return iso === '' || Number.isNaN(d.getTime()) ? null : d;
}

/** When a message was written, as it reads after a name: 'today at 14:05', 'on Monday at 09:12', 'on 3 November'. Empty when the time cannot be read. */
export function when(iso: string, now: Date, zone: string): string {
  const d = dateOf(iso);
  if (d === null) return '';
  const a = partsOf(d, zone);
  const b = partsOf(now, zone);
  const days = Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / DAY_MS);
  if (days <= 0) return `today at ${a.time}`;
  if (days === 1) return `yesterday at ${a.time}`;
  if (days <= 6) return `on ${a.weekday} at ${a.time}`;
  const date = `${a.day} ${MONTHS[a.month - 1]}`;
  return a.year === b.year ? `on ${date}` : `on ${date} ${a.year}`;
}

/** The hour and minute in the zone: '14:32'. Empty when the time cannot be read. */
export function clock(iso: string, zone: string): string {
  const d = dateOf(iso);
  return d === null ? '' : partsOf(d, zone).time;
}
