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

/** How many letters must change, come or go to turn one word into the other. */
function lettersApart(a: string[], b: string[]): number {
  let row = b.map((_, j) => j + 1);
  for (let i = 0; i < a.length; i++) {
    let left = i + 1;        // the cell to the left in this row
    let corner = i;          // the cell up and to the left
    row = row.map((up, j) => {
      const here = Math.min(up + 1, left + 1, corner + (a[i] === b[j] ? 0 : 1));
      corner = up;
      left = here;
      return here;
    });
  }
  return row.at(-1) ?? a.length;
}

/**
 * Whether two first names read alike, so that side by side one could be taken for the other or for a slip of the pen:
 * the same name, or names a third of their letters apart at most, whatever their case and accents ('Sophia' and
 * 'Sofia', 'Jon' and 'John').
 */
export function alike(a: string, b: string): boolean {
  const letters = (name: string): string[] => [...name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()];
  const [x, y] = [letters(a), letters(b)];
  return lettersApart(x, y) * 3 <= Math.max(x.length, y.length);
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

// ---- when a promise comes back

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;
const NEAR_HOUR_MS = 15 * MINUTE_MS;   // 'in an hour' is said for an hour from now, give or take this
const EVENING = 18;                    // from this hour today is 'tonight'
const NIGHT = 21;                      // later past this hour, or before MORNING, waits for the morning
const MORNING = 9;
const LATER_MS = 3 * HOUR_MS;

/** Days from the wearer's today to the day of `d`, in the zone. */
function daysTo(d: Date, now: Date, zone: string): number {
  const a = partsOf(d, zone);
  const b = partsOf(now, zone);
  return Math.round((Date.UTC(a.year, a.month - 1, a.day) - Date.UTC(b.year, b.month - 1, b.day)) / DAY_MS);
}

/**
 * When a promise is due, as Fidget says it after 'I'll remind you' and as the phone page lists it: 'in an hour', 'at 15:00',
 * 'tonight', 'tomorrow', 'on Friday', 'on 3 December'. One that fell due reads as plainly: 'at 09:00' earlier today,
 * 'yesterday', then its date. Empty when the time cannot be read.
 */
export function dueWhen(iso: string, now: Date, zone: string): string {
  const d = dateOf(iso);
  if (d === null) return '';
  const ahead = d.getTime() - now.getTime();
  if (Math.abs(ahead - HOUR_MS) <= NEAR_HOUR_MS) return 'in an hour';
  const p = partsOf(d, zone);
  const days = daysTo(d, now, zone);
  if (days === 0) return ahead > 0 && Number(p.time.slice(0, 2)) >= EVENING ? 'tonight' : `at ${p.time}`;
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  if (days > 1 && days <= 6) return `on ${p.weekday}`;
  const date = `${p.day} ${MONTHS[p.month - 1]}`;
  return p.year === partsOf(now, zone).year ? `on ${date}` : `on ${date} ${p.year}`;
}

/** How far the zone's clock is ahead of UTC at a moment, in ms. */
function offsetAt(ms: number, zone: string): number {
  const p = partsOf(new Date(ms), zone);
  const [h, m] = p.time.split(':').map(Number);
  return Date.UTC(p.year, p.month - 1, p.day, h, m) - Math.floor(ms / MINUTE_MS) * MINUTE_MS;
}

const two = (n: number): string => String(n).padStart(2, '0');

/** A moment as an ISO time in the zone, to the minute, with that day's offset: '2026-11-25T12:00:00+02:00'. */
export function isoIn(ms: number, zone: string): string {
  const p = partsOf(new Date(ms), zone);
  const off = Math.round(offsetAt(ms, zone) / MINUTE_MS);
  const sign = off < 0 ? '-' : '+';
  const a = Math.abs(off);
  return `${p.year}-${two(p.month)}-${two(p.day)}T${p.time}:00${sign}${two(Math.floor(a / 60))}:${two(a % 60)}`;
}

/** 09:00 in the zone on the day `days` after the day of `ms`. */
function nineOn(ms: number, days: number, zone: string): number {
  const p = partsOf(new Date(ms), zone);
  const wall = Date.UTC(p.year, p.month - 1, p.day + days, MORNING, 0);
  // The offset of that morning, found from a guess: twice is enough across a change of the clocks.
  let at = wall - offsetAt(wall, zone);
  at = wall - offsetAt(at, zone);
  return at;
}

/** 09:00 tomorrow in the zone, as an ISO time. */
export function nineTomorrow(ms: number, zone: string): string {
  return isoIn(nineOn(ms, 1, zone), zone);
}

/** A promise put off: three hours on, or the next 09:00 when that falls in the night (past 21:00, or before 09:00). */
export function laterFrom(ms: number, zone: string): string {
  const later = ms + LATER_MS;
  const p = partsOf(new Date(later), zone);
  const hour = Number(p.time.slice(0, 2));
  const night = hour < MORNING || hour > NIGHT || (hour === NIGHT && p.time !== '21:00');
  if (!night) return isoIn(later, zone);
  // The next 09:00 after now: this morning's when it is still before nine, else tomorrow's.
  const today = nineOn(ms, 0, zone);
  return isoIn(today > ms ? today : nineOn(ms, 1, zone), zone);
}
