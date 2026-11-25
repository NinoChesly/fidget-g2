// Promises (pledges in code, since Promise is the language's): what the writer said of one, read and checked by code.
// The writer works out the due time; code only takes one that is a real time, today or later, and within a year.

import type { Pledge } from '@fidget/shared';
import { clean } from '../writer/prompts';

const DAY = 86_400_000;
const YEAR_MS = 365 * DAY;
const TEXT_MAX = 200;      // as the wire takes it
const NAME_MAX = 80;
export const PLEDGE_WORDS_MAX = 16;   // a first line a little over the prompt's 10 words is kept; a longer one is no promise

export interface PledgeReading { text: string; who: string | null; due: string | null }

interface Wall { y: number; mo: number; d: number; h: number; mi: number }

/** The wall clock in a zone at an instant; UTC for a zone the runtime does not know. */
function wallAt(ms: number, zone: string): Wall {
  let parts: Intl.DateTimeFormatPart[];
  const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
  try {
    parts = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: zone }).formatToParts(ms);
  } catch {
    parts = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).formatToParts(ms);
  }
  const n = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { y: n('year'), mo: n('month'), d: n('day'), h: n('hour') % 24, mi: n('minute') };
}

/** The zone's offset from UTC at an instant, in minutes. */
function offsetAt(ms: number, zone: string): number {
  const w = wallAt(ms, zone);
  const asUtc = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi);
  return Math.round((asUtc - Math.floor(ms / 60_000) * 60_000) / 60_000);
}

/** The instant a wall time in a zone stands for. */
function instantOf(w: Wall, zone: string): number {
  const guess = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi);
  const first = guess - offsetAt(guess, zone) * 60_000;
  const second = guess - offsetAt(first, zone) * 60_000;
  return second;
}

const two = (n: number) => String(n).padStart(2, '0');

/** An instant as the wire carries a time: the wall clock in the zone, with its offset. */
export function zoneIso(ms: number, zone: string): string {
  const w = wallAt(ms, zone);
  const off = offsetAt(ms, zone);
  const sign = off < 0 ? '-' : '+';
  const abs = Math.abs(off);
  return `${w.y}-${two(w.mo)}-${two(w.d)}T${two(w.h)}:${two(w.mi)}:00${sign}${two(Math.floor(abs / 60))}:${two(abs % 60)}`;
}

/** The start of the wearer's day at an instant. */
function startOfDay(ms: number, zone: string): number {
  const w = wallAt(ms, zone);
  return instantOf({ ...w, h: 0, mi: 0 }, zone);
}

/** The end of the wearer's day at an instant: the start of the next. */
function endOfDay(ms: number, zone: string): number {
  const w = wallAt(ms, zone);
  const next = new Date(Date.UTC(w.y, w.mo - 1, w.d + 1));
  return instantOf({ y: next.getUTCFullYear(), mo: next.getUTCMonth() + 1, d: next.getUTCDate(), h: 0, mi: 0 }, zone);
}

/**
 * The writer's `due:` value: a wall time in the wearer's zone ("2026-11-27T09:00"). null for none, and for a time before today
 * or more than a year away; 'bad' for anything that is not a real time.
 */
export function dueOf(said: string, now: Date, zone: string): string | null | 'bad' {
  const value = said.trim();
  if (/^none\.?$/i.test(value)) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::00)?$/.exec(value);
  if (!m) return 'bad';
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const day = new Date(Date.UTC(y, mo - 1, d));
  if (day.getUTCFullYear() !== y || day.getUTCMonth() !== mo - 1 || day.getUTCDate() !== d || h > 23 || mi > 59) return 'bad';
  const at = instantOf({ y, mo, d, h, mi }, zone);
  const nowMs = now.getTime();
  if (at < startOfDay(nowMs, zone) || at > nowMs + YEAR_MS) return null;
  return zoneIso(at, zone);
}

/**
 * The writer's answer for a promise: the promise as one line, then `who:` and `due:`. Null when it parses badly (no first
 * line, a line missing or twice, more than was asked, a due time that is not a time, a line too long): it is dropped, never guessed.
 */
export function readPledge(raw: string, now: Date, zone: string): PledgeReading | null {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== '');
  if (lines.length !== 3) return null;
  const [first, ...hidden] = lines;
  if (/^(who|due)\s*:/i.test(first)) return null;
  const field = (name: string) => {
    const found = hidden.filter((l) => new RegExp(`^${name}\\s*:`, 'i').test(l));
    return found.length === 1 ? found[0].slice(found[0].indexOf(':') + 1).trim() : null;
  };
  const whoSaid = field('who');
  const dueSaid = field('due');
  if (whoSaid === null || dueSaid === null) return null;
  const text = clean(first);
  if (text === '' || text.length > TEXT_MAX || text.split(/\s+/).length > PLEDGE_WORDS_MAX) return null;
  const name = whoSaid.replace(/[.,;:!?]+$/u, '').trim();
  if (name === '' || name.length > NAME_MAX || !/\p{L}/u.test(name)) return null;
  const due = dueOf(dueSaid, now, zone);
  if (due === 'bad') return null;
  return { text, who: /^none$/i.test(name) ? null : name, due };
}

function firstWord(text: string): string {
  return (text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/\p{L}+/u) ?? [''])[0];
}

/**
 * Whether the writer put the promise as one owed to the wearer: someone else's starts with their name, or "They" when no name
 * is known ("Alex pays you back tomorrow."); the wearer's own is an instruction ("Send Leo the deck by Friday.").
 */
export function owedForm(text: string, who: string | null): boolean {
  const lead = firstWord(text);
  return lead === 'they' || (who !== null && lead === firstWord(who));
}

// Words that say nothing of what is owed: whether a promise is a double is told by the rest.
const LIGHT = new Set(['the', 'a', 'an', 'to', 'by', 'on', 'at', 'in', 'for', 'of', 'you', 'your', 'i', 'me', 'my', 'it', 'and', 'them', 'they', 'their', 'back', 'about']);

function gist(text: string): Set<string> {
  const words = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(words.filter((w) => !LIGHT.has(w)).map((w) => w.replace(/s$/u, '')));
}

function fold(name: string | null): string | null {
  return name === null ? null : firstWord(name);
}

/** Whether a promise says what an open one already says: the same way round, the same person, and the same thing. */
export function sameAs(a: Pledge, b: Pledge): boolean {
  if (a.mine !== b.mine) return false;
  const samePerson = a.person && b.person ? a.person.chat === b.person.chat : fold(a.name) === fold(b.name);
  if (!samePerson) return false;
  const x = gist(a.text);
  const y = gist(b.text);
  const shared = [...x].filter((w) => y.has(w)).length;
  const all = new Set([...x, ...y]).size;
  return all > 0 && shared / all >= 0.6;
}

/** Whether a promise is due by the end of the wearer's day, overdue included. */
export function dueToday(p: Pledge, now: Date, zone: string): boolean {
  return p.due !== null && Date.parse(p.due) < endOfDay(now.getTime(), zone);
}

/** The home card's last sentence: what is due today or overdue, the oldest first and the rest counted; null when nothing is. */
export function dueLine(open: Pledge[], now: Date, zone: string): string | null {
  const due = open.filter((p) => dueToday(p, now, zone)).sort((a, b) => Date.parse(a.due!) - Date.parse(b.due!));
  if (due.length === 0) return null;
  if (due.length === 1) return `Due today: ${due[0].text}`;
  return `Due today: ${due[0].text.replace(/[.!?]+$/u, '')}, and ${due.length - 1} more.`;
}
