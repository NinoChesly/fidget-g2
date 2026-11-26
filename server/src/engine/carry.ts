// What a session hands the next one at a renew, through the app, so the wearer never sees the seam: the talk he follows,
// the answer before, who and what is on the lens, and on the sample inbox the messages this session added and when and in
// which zone the sample was made, so the next one is made the same.
// It is context only. The next session reads it as data it does not trust: whatever is not whole, too long, too many,
// run out or in the future is dropped, whole or line by line, and nothing in it ever acts by itself.
// It is never logged and never stored: the app keeps it in memory until the hello of the session the renew opened.

import { CARRY_MAX, carryOf } from '@fidget/shared';
import type { Added, InboxPerson, Made } from '../inbox/types';
import type { Before } from './turn';
import { TALK_KEEP_MS, type TalkLine, type Voice } from './talk';
import { FOLLOW_MS } from './world';

/** What is handed over, with every time on the clock of the session that holds it. */
export interface Handover {
  talk: TalkLine[];
  before: (Before & { who: Voice; at: number }) | null;              // at: when the answer went out
  lens: { person: InboxPerson; at: number } | null;                   // the person on the lens for a spoken answer, since `at`
  shown: { kind: 'answer' | 'whisper' | 'incoming'; at: number; ms: number; texts: string[] } | null;   // the card the server believes is up
  came: { person: InboxPerson; text: string } | null;                 // the message on that card, when it is one that came in
  sample: { added: Added[]; arrived: boolean; made?: Made } | null;   // arrived: its first new message has come; made: when, in which zone, it was made
}

const VERSION = 1;
const TEXT_MAX = 400;            // a line, a question, an answer or a card's text
const ADDED_TEXT_MAX = 500;
const TALK_MAX = 30;             // 90 seconds of talk is about twenty lines
const ADDED_MAX = 20;
const ADDED_AGE_MAX = 86_400_000;
const MADE_AGE_MAX = 86_400_000;   // a sample made longer ago than this is made afresh
const ZONE_MAX = 64;               // the longest zone name taken; the runtime's own are shorter
const LEFT_MAX = 30_000;         // the most a lens person or a card may have left
const LENS_KEEP_MS = 30_000;     // a lens person's life, as the session keeps it
const SKEW_MS = 2_000;           // two machines' clocks may differ this much
const TOPICS: ReadonlySet<string> = new Set(['world', 'inbox', 'person', 'promises']);
const KINDS: ReadonlySet<string> = new Set(['answer', 'whisper', 'incoming']);

type Fields = Record<string, unknown>;
type WirePerson = { name: string; network: string; chat: string };

const NOTHING: Handover = { talk: [], before: null, lens: null, shown: null, came: null, sample: null };

function cut(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length <= max ? text : chars.slice(0, max).join('');
}

function wirePerson(p: InboxPerson): WirePerson {
  return { name: p.name, network: p.network, chat: p.chat };
}

/** The carry for the next session, or null when there is nothing to carry. Always within 16 KB: the oldest line of the talk and the oldest message go, by turns. */
export function writeCarry(h: Handover, now: number): string | null {
  const talk = h.talk.filter((l) => now - l.at < TALK_KEEP_MS).slice(-TALK_MAX).map((l) => [l.who, cut(l.text, TEXT_MAX), Math.max(0, now - l.at)]);
  const b = h.before && now - h.before.at < FOLLOW_MS ? h.before : null;
  const before = b && {
    question: cut(b.question, TEXT_MAX), answer: cut(b.answer, TEXT_MAX), quiet: b.quiet, topic: b.topic,
    person: b.person && wirePerson(b.person), ...(b.tell ? { tell: true } : {}), who: b.who, ago: Math.max(0, now - b.at),
  };
  const lensLeft = h.lens ? h.lens.at + LENS_KEEP_MS - now : 0;
  const lens = h.lens && lensLeft > 0 ? { person: wirePerson(h.lens.person), left: Math.min(LEFT_MAX, lensLeft) } : null;
  const cardLeft = h.shown ? h.shown.at + h.shown.ms - now : 0;
  const card = h.shown && cardLeft > 0 ? {
    kind: h.shown.kind, left: Math.min(LEFT_MAX, cardLeft), texts: h.shown.texts.slice(0, 2).map((t) => cut(t, TEXT_MAX)),
    ...(h.shown.kind === 'incoming' && h.came ? { came: { person: wirePerson(h.came.person), text: cut(h.came.text, TEXT_MAX) } } : {}),
  } : null;
  const added = (h.sample?.added ?? []).slice(-ADDED_MAX).map((m) => ({ chat: m.chat, mine: m.mine, text: cut(m.text, ADDED_TEXT_MAX), ago: Math.max(0, now - m.at) }));
  const given = h.sample?.made;
  const made = given && Number.isInteger(given.at) && given.zone.length > 0 && Array.from(given.zone).length <= ZONE_MAX
    ? { ago: Math.max(0, now - given.at), zone: given.zone } : null;
  const sample = h.sample && (added.length > 0 || h.sample.arrived || made) ? { added, arrived: h.sample.arrived, ...(made ? { made } : {}) } : null;
  if (talk.length === 0 && !before && !lens && !card && !sample) return null;
  for (let turn = 0; ; turn += 1) {
    const raw = JSON.stringify({ v: VERSION, at: now, talk, before, lens, card, sample });
    if (carryOf(raw) !== null) return raw;
    if (talk.length === 0 && added.length === 0) return null;
    if (added.length === 0 || (turn % 2 === 0 && talk.length > 0)) talk.shift();
    else added.shift();
  }
}

function fields(x: unknown): Fields | null {
  return typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Fields) : null;
}

function text(x: unknown, max: number): string | null {
  return typeof x === 'string' && x.length > 0 && Array.from(x).length <= max ? x : null;
}

/** An age in whole milliseconds, never in the future; plus the time on the way. Null when it is not one. */
function age(x: unknown, transit: number): number | null {
  return typeof x === 'number' && Number.isInteger(x) && x >= 0 ? x + transit : null;
}

function left(x: unknown): number | null {
  return typeof x === 'number' && Number.isInteger(x) && x > 0 && x <= LEFT_MAX ? x : null;
}

function isVoice(x: unknown): x is Voice {
  return x === 'self' || x === 'other';
}

function person(x: unknown): InboxPerson | null {
  const p = fields(x);
  if (!p) return null;
  const name = text(p.name, 200);
  const network = text(p.network, 40);
  const chat = text(p.chat, 200);
  return name && network && chat ? { name, network, chat, lastAt: null, unread: 0 } : null;
}

function talkOf(x: unknown, now: number, transit: number): TalkLine[] {
  if (!Array.isArray(x) || x.length > TALK_MAX) return [];
  return x.flatMap((l): TalkLine[] => {
    if (!Array.isArray(l) || l.length !== 3) return [];
    const [who, said, ago] = l as unknown[];
    const words = text(said, TEXT_MAX);
    const a = age(ago, transit);
    return isVoice(who) && words !== null && a !== null && a < TALK_KEEP_MS ? [{ who, text: words, at: now - a }] : [];
  });
}

function beforeOf(x: unknown, now: number, transit: number): Handover['before'] {
  const b = fields(x);
  if (!b) return null;
  const question = text(b.question, TEXT_MAX);
  const answer = text(b.answer, TEXT_MAX);
  const a = age(b.ago, transit);
  const who = b.who;
  const topic = b.topic;
  const p = b.person === null ? null : person(b.person);
  if (question === null || answer === null || a === null || a >= FOLLOW_MS || !isVoice(who) || typeof b.quiet !== 'boolean') return null;
  if (typeof topic !== 'string' || !TOPICS.has(topic) || (b.person !== null && p === null) || (b.tell !== undefined && b.tell !== true)) return null;
  return { question, answer, quiet: b.quiet, topic: topic as Before['topic'], person: p, ...(b.tell === true ? { tell: true } : {}), who, at: now - a };
}

function lensOf(x: unknown, now: number, transit: number): Handover['lens'] {
  const l = fields(x);
  const p = l && person(l.person);
  const ms = l && left(l.left);
  if (!p || ms === null || ms - transit <= 0) return null;
  return { person: p, at: now - transit - (LENS_KEEP_MS - ms) };
}

function cardOf(x: unknown, now: number, transit: number): Pick<Handover, 'shown' | 'came'> {
  const none = { shown: null, came: null };
  const c = fields(x);
  const ms = c && left(c.left);
  if (!c || ms === null || ms - transit <= 0 || typeof c.kind !== 'string' || !KINDS.has(c.kind)) return none;
  const texts = Array.isArray(c.texts) ? c.texts : [];
  if (texts.length < 1 || texts.length > 2 || !texts.every((t) => typeof t === 'string' && Array.from(t).length <= TEXT_MAX)) return none;
  const kind = c.kind as 'answer' | 'whisper' | 'incoming';
  const shown = { kind, at: now, ms: ms - transit, texts: texts as string[] };
  const m = kind === 'incoming' ? fields(c.came) : null;
  const p = m && person(m.person);
  const said = m && text(m.text, TEXT_MAX);
  return { shown, came: p && said ? { person: p, text: said } : null };
}

function sampleOf(x: unknown, now: number, transit: number): Handover['sample'] {
  const s = fields(x);
  if (!s) return null;
  const list = Array.isArray(s.added) && s.added.length <= ADDED_MAX ? s.added : [];
  const added = list.flatMap((x): Added[] => {
    const m = fields(x);
    const chat = m && text(m.chat, 200);
    const said = m && text(m.text, ADDED_TEXT_MAX);
    const a = m && age(m.ago, transit);
    return m && chat && said && a !== null && a <= ADDED_AGE_MAX && typeof m.mine === 'boolean' ? [{ chat, mine: m.mine, text: said, at: now - a }] : [];
  });
  const kept = fields(s.made);
  const ago = kept ? age(kept.ago, transit) : null;
  const zone = kept ? text(kept.zone, ZONE_MAX) : null;
  return { added, arrived: s.arrived === true, ...(ago !== null && ago <= MADE_AGE_MAX && zone !== null ? { made: { at: now - ago, zone } } : {}) };
}

/** What the session before handed over, placed on this session's clock. Anything it cannot trust is left out; never an error. */
export function readCarry(raw: string, now: number): Handover {
  let x: unknown;
  try {
    x = carryOf(raw) === null ? null : JSON.parse(raw);
  } catch {
    return NOTHING;
  }
  const w = fields(x);
  if (!w || w.v !== VERSION || typeof w.at !== 'number' || !Number.isFinite(w.at) || w.at > now + SKEW_MS) return NOTHING;
  const transit = Math.max(0, now - w.at);
  return {
    talk: talkOf(w.talk, now, transit),
    before: beforeOf(w.before, now, transit),
    lens: lensOf(w.lens, now, transit),
    ...cardOf(w.card, now, transit),
    sample: sampleOf(w.sample, now, transit),
  };
}
