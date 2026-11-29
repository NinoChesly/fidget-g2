// The messages the glasses and the server exchange over one WebSocket.
// Text frames carry JSON. Binary frames from the client are audio: PCM, 16 kHz, 16-bit little-endian, mono.

export const PROTOCOL_VERSION = 1;

export type ClientMessage =
  | { t: 'hello'; v: 1; mode: 'sample' | 'account'; cheslyKey?: string; listen: 'always' | 'hold'; zone: string; picked?: string[] | 'all'; voices?: 'all' | 'mine'; arrived?: true; carry?: string; arrive?: Arrive; suggest?: false; me?: string; name?: string }   // suggest false: no reply suggested for a new message in this session (the tour)   // arrived: the sample inbox's first new message has already come to this lens; carry: what the session before handed over with its renew
  // me: the wearer's secret id, made once on the phone, whose notes the session keeps (on an account the key gives it instead); name: what the wearer is called
  | { t: 'say'; text: string; heard?: boolean; who?: 'self' | 'other' }   // a typed sentence; heard: true sends it through the judge like speech; who: whose voice a heard line is in; without it, the wearer's
  | { t: 'hold'; on: boolean }
  | { t: 'send'; draft: string }
  | { t: 'drop' }
  | { t: 'other' }                                 // the next person who matches
  | { t: 'record'; off: boolean }
  | { t: 'listen'; mode: 'always' | 'hold' }
  | { t: 'people'; picked: string[] | 'all' }     // whose new messages may come to the lens: chat ids, or every direct chat
  | { t: 'now' }                                   // a tap on a dark lens: who is waiting on the wearer
  | { t: 'voice'; who: 'self' | 'other' }         // the audio frames that follow are in this voice
  | { t: 'voices'; mode: 'all' | 'mine' }          // whose voices Fidget may hear
  // no whispers for five minutes, or for forMs when it is given: what is left of a hush, told again to a session after a ready
  | { t: 'hush'; forMs?: number }
  | { t: 'keep' }                                  // the wearer kept the card that is up: whoever it is about stays on the lens
  | { t: 'closed' }                                // the wearer swiped away the new message on the lens: it is no longer up
  | { t: 'unseen'; draft: string }                 // the reply he suggested for a new message came when the lens no longer showed that message: it was never shown
  | { t: 'pledges'; open: Pledge[] }               // the open promises the phone keeps, after every ready and on every change; the server holds them in memory only
  | { t: 'nudge'; id: string }                     // write the person a message about the promise they made
  // The wearer's own voice, taught on the phone: 16 kHz 16-bit mono sound, 3 to 12 seconds, as base64, given to each session as it
  // starts and held in its memory only, for the check of whose voice a line is in. With no sound, the session forgets it.
  | { t: 'clip'; pcm?: string }
  // He reads the ready text out loud so Fidget learns his voice (on), and has stopped (off). Meanwhile the audio frames are the
  // reading's alone: the session's speech to text hears them, and it judges, notes and writes nothing of them, only `read`.
  | { t: 'read'; on: boolean }
  | { t: 'mine'; id: string; yes: boolean }        // the wearer's answer to `whose`: a tap (yes), a swipe or its time running out (no)
  | { t: 'forget'; id?: string }                   // forget one note, by its id, or with none every note
  | { t: 'remember'; on: boolean }                 // whether he writes notes from the talk
  | { t: 'name'; name: string }                    // what the wearer is called; empty for no name
  // the lens shows that question now: under its draft, or on a card of its own once a tap on the dark lens brought it up
  | { t: 'asked'; id: string }
  // The voices he knows: whether he learns and knows them (off until the wearer turns it on), forget one voice by its id or with none
  // every voice, and the wearer's name for a voice he heard (an unnamed one, or a known one renamed)
  | { t: 'prints'; on: boolean }
  | { t: 'unprint'; id?: string }
  | { t: 'whois'; id: string; name: string }
  // the sample inbox only, for scripts: the session's clock moves on this many ms, as if that time had passed
  | { t: 'clock'; ms: number }
  | { t: 'ping' };                                 // the link is alive: the server answers with pong

/** What only the wearer may cause, as the lens names it: write, change, send or drop a message, or stop the listening. */
export type Does = 'write' | 'change' | 'send' | 'drop' | 'stop';

export interface Person { name: string; network: string; chat: string; others: number }
export interface Bubble { from: string; mine: boolean; at: string; text: string }
/** A promise: in code a pledge, since Promise is the language's. */
export interface Pledge {
  id: string;
  text: string;                          // what is owed, as one short line: "Send Leo the deck by Friday."
  mine: boolean;                         // true: the wearer owes it; false: it is owed to the wearer
  name: string | null;                   // the other person, as said; null when nobody was named
  person: Person | null;                 // that person's chat, when the inbox has them
  due: string | null;                    // when to bring it up again: an ISO time with its offset; null when no time was said
  at: string;                            // when it was said or written, an ISO time
  from: 'talk' | 'sent' | 'message';     // heard in the conversation, in a message the wearer sent, or in one that came in
}
/** A note he kept from the talk: about whom (a name, or null for nobody), whether it is about the wearer, and when it was heard. */
// by: the name of the voice that said it, when he knew that voice; yours: the wearer said it. Neither when voices were off, or for a
// voice he did not know.
export interface Note { id: string; at: string; about: string | null; mine: boolean; text: string; by?: string; yours?: true }
/** A voice he knows: its name, the person in the chats it is linked to (null when none, or more than one, has that first name), and when he learned it. */
export interface KnownVoice { id: string; name: string; about: string | null; at: string }
/** A voice he heard and holds a few days for the wearer to name: one line it said, and when it was first heard. */
export interface HeardVoice { id: string; line: string; at: string }
export interface Source { from: string; network: string; at: string; text: string; mine: boolean; thread: Bubble[]; hit: number }   // thread: up to four messages of the chat in time order; the source message is thread[hit]
/** A message in someone else's chat that a draft took what it says from: shown with the draft, so the wearer sees where it came from. */
export interface Used { from: string; network: string; at: string; text: string }
/** For the bench only (SCORES): the session's rough place, and every temperature (°C) and sky the writer was given. */
export interface LiveFacts { city: string | null; region: string | null; country: string | null; temps: number[]; words: string[] }
/** Sample mode only, for scripts and the bench: one more new message from that sample chat, this long after `ready`. Ignored on an account. */
export interface Arrive { chat: string; text: string; afterMs: number }

export type ServerEvent =
  | { t: 'ready'; v: 1; mode: 'sample' | 'account'; listen: 'always' | 'hold'; voices: 'all' | 'mine' }
  | { t: 'heard'; text: string; final: boolean }  // what the wearer said; the lens shows it only inside a catch
  | { t: 'catch'; kind: 'tell' | 'ask' | null }
  | { t: 'person'; person: Person }
  // looking: in someone else's chat for what the message being written needs; name: whose, as the inbox has them
  | { t: 'step'; step: 'finding' | 'reading' | 'further' | 'writing' | 'looking'; name?: string }
  | { t: 'words'; text: string }                  // the line so far, cumulative
  // answers: the newest message of theirs it answers; more: the earlier ones it answers too, oldest first. suggested: he proposed the
  // words, the wearer did not say them. arrived: he proposed them for a new message that just came, and nobody asked. uses: what it
  // took from other chats. newer: messages of theirs that came after it was written, oldest first, shown above it and never what it
  // answers; a draft a line writes in place of the one that waited, in the same chat, keeps those of the old one it does not
  // answer. wrote: other people whose new messages wait for it to go, oldest first: its card names them, and their messages come
  // once it has gone. The same draft (its id) comes again when either changes. age: the draft comes back to the lens, as it was
  // shown, its newer messages with it, after a line's card took its place, this many ms after it was first shown; its time to wait
  // runs from then
  | { t: 'draft'; id: string; person: Person; text: string; answers?: Bubble; more?: Bubble[]; suggested?: true; arrived?: true; uses?: Used[]; newer?: Bubble[]; wrote?: Person[]; age?: number }
  // the draft being written answers these messages of theirs (message: the newest; more: earlier ones, oldest first): after `person`,
  // before the draft's first `words`
  | { t: 'replying'; person: Person; message: Bubble; more?: Bubble[] }
  | { t: 'sendit'; id: string }                            // the wearer said to send the draft that waits: the lens starts its send window, as after a tap
  | { t: 'unsure'; id: string }                            // the wearer said something about the draft that waits that may mean send or drop: the lens asks
  | { t: 'whisper'; asked: string }               // an answer nobody asked him for is on its way: its `words` follow, then `answer` with quiet
  // both null when the answer is not about one chat; quiet: a whisper; heard: the answer came from a note, and when that was heard
  // by: the note was said in the voice of someone he knows, by that name; yours: in the wearer's own voice
  | { t: 'answer'; text: string; person: Person | null; source: Source | null; quiet?: boolean; heard?: string; by?: string; yours?: true }
  | { t: 'notfound'; person: Person | null; name?: string }   // null: no person could be told from the line; name: the one it named, whom the inbox does not have
  // a draft put away while a line's card or another draft stood in its place, whose time on the lens ran out before it could come
  // back: once what stood in front of it has gone and had its time, the lens says once that it was not sent, and today's trail
  // keeps it with its words
  | { t: 'lapsed'; id: string; person: Person; text: string }
  | { t: 'sending'; id: string }
  | { t: 'sent'; id: string; at: string; sample: boolean }
  | { t: 'failed'; id: string; certain: boolean }
  // pledge: a promise's own, dropped once its words were out (one said again, or none to keep): the lens closes its card and no other
  | { t: 'dismiss'; why: 'not_for_fidget' | 'scratched' | 'dropped' | 'declined'; pledge?: true }
  | { t: 'offrecord'; off: boolean }
  // busy: the address holds as many sessions as the server allows; the socket closes after it, and the app tries again later.
  // resting: a provider refused the key or the balance; the session asks none for a while
  | { t: 'error'; kind: 'chesly_key' | 'chesly_plan' | 'chesly_down' | 'send_limit' | 'speech' | 'engine' | 'off' | 'busy' | 'resting'; retryIn?: number }
  // a new message from someone picked; gist: one line, when the message is long; asked: the wearer asked to answer it, it did not just arrive
  | { t: 'incoming'; person: Person; message: Bubble; gist: string | null; asked?: true }
  | { t: 'chats'; people: Person[]; picked: string[] | 'all' }                    // the recent direct chats and who is picked, for the phone page
  | { t: 'pledging'; said: string }               // a promise was heard and is being written down: its `words` follow, then `pledge`
  | { t: 'pledge'; pledge: Pledge; quiet: boolean }   // a promise to keep; quiet: nobody spoke to him. With no `pledging` before it (from a message), it is kept with no card of its own
  | { t: 'wake' }                                 // his name alone: the lens does what a tap on a dark lens does, and who is waiting follows
  // the judge's scores for a line judged whole (his name, a request about messages, a question about the world, the same talk, a follow-up),
  // null when not asked; only when the server's SCORES is 1, for the bench. live: the rough place and every temperature and sky the
  // writer was given (live-answers), so the bench can check a live answer and that nothing in it was made up
  | { t: 'judged'; named: number | null; for_fidget: number | null; answerable: number | null; same_talk: number | null; follows: number | null; pledge?: number | null; live?: LiveFacts }
  // open a new session; this one is near its limits. carry: what the next session needs to follow on, opaque to the app,
  // which keeps it in memory only and gives it back once, in the hello of the session it opens in answer
  | { t: 'renew'; carry?: string }
  // A line in the wearer's voice that does not sound like him, or another voice's line that does, would write, change, send or drop a
  // message, or stop the listening: the lens asks "Was that you?", and only a tap answers yes. heard: the line; draft: the draft the
  // question is about, by id, when it is about one
  | { t: 'whose'; id: string; heard: string; does: Does; draft?: string }
  // the wearer's notes, newest first, after a ready of a session that keeps them; on: whether he writes notes; name: what the wearer
  // is called, as the notes keep it
  | { t: 'notes'; notes: Note[]; on: boolean; name?: string }
  | { t: 'noted'; note: Note }                     // a note he just wrote
  // the voices he knows and those he holds unnamed, after a ready of a session that keeps notes and on every change; on: whether he
  // learns and knows voices; learned: the name of a voice he just learned
  | { t: 'prints'; on: boolean; known: KnownVoice[]; heard: HeardVoice[]; learned?: string }
  // how many of the ready text's words the reading has come to so far, from its start (see reading.ts); on every change
  | { t: 'read'; words: number }
  // the wearer asked him, in their own words, to learn their voice: the lens begins the reading that teaches it
  | { t: 'teach' }
  | { t: 'pong' };                                 // the answer to the app's ping

const CHESLY_KEY = /^ck_live_\S{16,}$/;
const SAY_MAX = 300;
const CLOCK_MAX_MS = 30 * 86_400_000;   // a script moves the clock on at most a month at a time
const PICKED_MAX = 50;
const CHAT_ID_MAX = 200;

/** The most a carry may be, in bytes of UTF-8. */
export const CARRY_MAX = 16_384;

/** The shortest and longest clip of the wearer's voice, in bytes of 16 kHz 16-bit mono sound: 3 and 12 seconds. */
export const CLIP_MIN_BYTES = 3 * 32_000;
export const CLIP_MAX_BYTES = 12 * 32_000;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
const ME = /^[A-Za-z0-9_-]{22,64}$/;   // the wearer's secret id: at least 128 random bits, base64url
const NAME_MAX = 60;

const PLEDGES_MAX = 50;
const PLEDGE_TEXT_MAX = 200;
const ARRIVE_MAX_MS = 600_000;   // the latest a sample arrival asked for on hello may come after `ready`
const HUSH_MAX_MS = 300_000;     // a hush lasts five minutes at most

type Fields = Record<string, unknown>;

function isListen(x: unknown): x is 'always' | 'hold' {
  return x === 'always' || x === 'hold';
}

function isVoices(x: unknown): x is 'all' | 'mine' {
  return x === 'all' || x === 'mine';
}

function isWho(x: unknown): x is 'self' | 'other' {
  return x === 'self' || x === 'other';
}

function stringOf(x: unknown, min: number, max: number): string | null {
  return typeof x === 'string' && x.length >= min && x.length <= max ? x : null;
}

/** Who is picked: the string `all`, or at most 50 chat ids of 1 to 200 characters. Anything else is null. */
function pickedOf(x: unknown): string[] | 'all' | null {
  if (x === 'all') return 'all';
  if (!Array.isArray(x) || x.length > PICKED_MAX) return null;
  const ids = x.map((id) => stringOf(id, 1, CHAT_ID_MAX));
  return ids.every((id) => id !== null) ? (ids as string[]) : null;
}

function personOf(x: unknown): Person | null {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return null;
  const p = x as Fields;
  const name = stringOf(p.name, 1, 200);
  const network = stringOf(p.network, 1, 40);
  const chat = stringOf(p.chat, 1, CHAT_ID_MAX);
  if (name === null || network === null || chat === null || typeof p.others !== 'number' || !Number.isFinite(p.others)) return null;
  return { name, network, chat, others: p.others };
}

function pledgeOf(x: unknown): Pledge | null {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return null;
  const p = x as Fields;
  const id = stringOf(p.id, 1, 64);
  const text = stringOf(p.text, 1, PLEDGE_TEXT_MAX);
  const at = stringOf(p.at, 1, 40);
  if (id === null || text === null || at === null || typeof p.mine !== 'boolean') return null;
  const name = p.name === null ? null : stringOf(p.name, 1, 80);
  const due = p.due === null ? null : stringOf(p.due, 1, 40);
  const person = p.person === null ? null : personOf(p.person);
  if ((p.name !== null && name === null) || (p.due !== null && due === null) || (p.person !== null && person === null)) return null;
  if (p.from !== 'talk' && p.from !== 'sent' && p.from !== 'message') return null;
  return { id, text, mine: p.mine, name, person, due, at, from: p.from };
}

/** A list of open promises: at most 50, every one whole. Anything else is null. The phone reads its stored list with it too. */
export function pledgesOf(x: unknown): Pledge[] | null {
  if (!Array.isArray(x) || x.length > PLEDGES_MAX) return null;
  const all = x.map(pledgeOf);
  return all.every((p) => p !== null) ? (all as Pledge[]) : null;
}

/** A carry: a string of 1 byte to 16 KB. Anything else is null. Its content is the server's to read, and to distrust. */
export function carryOf(x: unknown): string | null {
  if (typeof x !== 'string' || x.length === 0 || x.length > CARRY_MAX) return null;
  return utf8Bytes(x) <= CARRY_MAX ? x : null;
}

/** The bytes a base64 string holds. */
export function clipBytes(pcm: string): number {
  const pad = pcm.endsWith('==') ? 2 : pcm.endsWith('=') ? 1 : 0;
  return (pcm.length / 4) * 3 - pad;
}

/** A clip: base64 of whole 16-bit samples, 3 to 12 seconds of them. Anything else is null. */
function clipOf(x: unknown): string | null {
  if (typeof x !== 'string' || x.length === 0 || x.length % 4 !== 0 || x.length > (CLIP_MAX_BYTES / 3) * 4 + 4 || !BASE64.test(x)) return null;
  const bytes = clipBytes(x);
  return bytes >= CLIP_MIN_BYTES && bytes <= CLIP_MAX_BYTES && bytes % 2 === 0 ? x : null;
}

function utf8Bytes(x: string): number {
  let n = 0;
  for (const ch of x) {
    const c = ch.codePointAt(0)!;
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return n;
}

/** What the wearer is called: trimmed, 0 to 60 characters, no control characters. Anything else is null. */
function nameOf(x: unknown): string | null {
  if (typeof x !== 'string') return null;
  const name = x.replace(/\s+/g, ' ').trim();
  return name.length <= NAME_MAX && !/[\u0000-\u001f\u007f]/.test(name) ? name : null;
}

/** One more new message for the sample inbox: a chat id, a text of 1 to 300 characters and 0 to 10 minutes. Anything else is null. */
function arriveOf(x: unknown): Arrive | null {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return null;
  const a = x as Fields;
  const chat = stringOf(a.chat, 1, CHAT_ID_MAX);
  const text = typeof a.text === 'string' && a.text.trim() !== '' ? stringOf(a.text, 1, SAY_MAX) : null;
  const ms = a.afterMs;
  if (chat === null || text === null || typeof ms !== 'number' || !Number.isInteger(ms) || ms < 0 || ms > ARRIVE_MAX_MS) return null;
  return { chat, text, afterMs: ms };
}

function hello(m: Fields): ClientMessage | null {
  if (m.v !== PROTOCOL_VERSION) return null;
  if (m.mode !== 'sample' && m.mode !== 'account') return null;
  if (!isListen(m.listen)) return null;
  const zone = stringOf(m.zone, 1, 64);
  if (zone === null) return null;
  const picked = m.picked === undefined ? undefined : pickedOf(m.picked);
  if (picked === null) return null;
  if (m.voices !== undefined && !isVoices(m.voices)) return null;
  const carry = carryOf(m.carry);   // a bad carry is no carry: the hello is still good
  const me = typeof m.me === 'string' && ME.test(m.me) ? m.me : null;   // a bad id or name is none: the hello is still good
  const name = nameOf(m.name);
  const pick = {
    ...(picked === undefined ? {} : { picked }),
    ...(m.voices === undefined ? {} : { voices: m.voices }),
    ...(m.arrived === true ? { arrived: true as const } : {}),
    ...(carry === null ? {} : { carry }),
    ...(m.suggest === false ? { suggest: false as const } : {}),
    ...(me === null ? {} : { me }),
    ...(name === null || name === '' ? {} : { name }),
  };
  const key = typeof m.cheslyKey === 'string' && CHESLY_KEY.test(m.cheslyKey) ? m.cheslyKey : null;
  if (m.mode === 'account') {
    if (key === null) return null;
    return { t: 'hello', v: 1, mode: 'account', cheslyKey: key, listen: m.listen, zone, ...pick };
  }
  // A bad arrival is none, and only the sample inbox takes one: the hello is still good.
  const arrive = arriveOf(m.arrive);
  return { t: 'hello', v: 1, mode: 'sample', listen: m.listen, zone, ...pick, ...(arrive === null ? {} : { arrive }) };
}

/** Reads one text frame from the client. Anything malformed or unknown is null; unknown fields are dropped. */
export function parseClientMessage(raw: string): ClientMessage | null {
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null || Array.isArray(m)) return null;
  const f = m as Fields;
  switch (f.t) {
    case 'hello':
      return hello(f);
    case 'say': {
      if (typeof f.text !== 'string') return null;
      const text = f.text.trim();
      if (text.length === 0 || text.length > SAY_MAX) return null;
      if (f.heard !== undefined && typeof f.heard !== 'boolean') return null;
      if (typeof f.heard !== 'boolean') return { t: 'say', text };
      // Whose voice counts only for a heard line.
      if (f.heard !== true || f.who === undefined) return { t: 'say', text, heard: f.heard };
      return isWho(f.who) ? { t: 'say', text, heard: true, who: f.who } : null;
    }
    case 'hold':
      return typeof f.on === 'boolean' ? { t: 'hold', on: f.on } : null;
    case 'send': {
      const draft = stringOf(f.draft, 1, 64);
      return draft === null ? null : { t: 'send', draft };
    }
    case 'drop':
      return { t: 'drop' };
    case 'other':
      return { t: 'other' };
    case 'record':
      return typeof f.off === 'boolean' ? { t: 'record', off: f.off } : null;
    case 'listen':
      return isListen(f.mode) ? { t: 'listen', mode: f.mode } : null;
    case 'people': {
      const picked = pickedOf(f.picked);
      return picked === null ? null : { t: 'people', picked };
    }
    case 'now':
      return { t: 'now' };
    case 'voice':
      return isWho(f.who) ? { t: 'voice', who: f.who } : null;
    case 'voices':
      return isVoices(f.mode) ? { t: 'voices', mode: f.mode } : null;
    case 'hush': {
      // How long it lasts: more than nothing, at most five minutes, in whole milliseconds.
      if (f.forMs === undefined) return { t: 'hush' };
      const ms = f.forMs;
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return null;
      return { t: 'hush', forMs: Math.min(Math.ceil(ms), HUSH_MAX_MS) };
    }
    case 'keep':
      return { t: 'keep' };
    case 'closed':
      return { t: 'closed' };
    case 'unseen': {
      const draft = stringOf(f.draft, 1, 64);
      return draft === null ? null : { t: 'unseen', draft };
    }
    case 'pledges': {
      const open = pledgesOf(f.open);
      return open === null ? null : { t: 'pledges', open };
    }
    case 'ping':
      return { t: 'ping' };
    case 'clip': {
      if (f.pcm === undefined) return { t: 'clip' };
      const pcm = clipOf(f.pcm);
      return pcm === null ? null : { t: 'clip', pcm };
    }
    case 'forget': {
      if (f.id === undefined) return { t: 'forget' };
      const id = stringOf(f.id, 1, 64);
      return id === null ? null : { t: 'forget', id };
    }
    case 'remember':
      return typeof f.on === 'boolean' ? { t: 'remember', on: f.on } : null;
    case 'read':
      return typeof f.on === 'boolean' ? { t: 'read', on: f.on } : null;
    case 'name': {
      const name = nameOf(f.name);
      return name === null ? null : { t: 'name', name };
    }
    case 'prints':
      return typeof f.on === 'boolean' ? { t: 'prints', on: f.on } : null;
    case 'unprint': {
      if (f.id === undefined) return { t: 'unprint' };
      const id = stringOf(f.id, 1, 64);
      return id === null ? null : { t: 'unprint', id };
    }
    case 'whois': {
      const id = stringOf(f.id, 1, 64);
      const name = nameOf(f.name);
      return id === null || name === null || name === '' ? null : { t: 'whois', id, name };
    }
    case 'clock':
      return typeof f.ms === 'number' && Number.isInteger(f.ms) && f.ms > 0 && f.ms <= CLOCK_MAX_MS ? { t: 'clock', ms: f.ms } : null;
    case 'asked': {
      const id = stringOf(f.id, 1, 64);
      return id === null ? null : { t: 'asked', id };
    }
    case 'mine': {
      const id = stringOf(f.id, 1, 64);
      return id === null || typeof f.yes !== 'boolean' ? null : { t: 'mine', id, yes: f.yes };
    }
    case 'nudge': {
      const id = stringOf(f.id, 1, 64);
      return id === null ? null : { t: 'nudge', id };
    }
    default:
      return null;
  }
}
