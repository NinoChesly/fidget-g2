// The messages the glasses and the server exchange over one WebSocket.
// Text frames carry JSON. Binary frames from the client are audio: PCM, 16 kHz, 16-bit little-endian, mono.

export const PROTOCOL_VERSION = 1;

export type ClientMessage =
  | { t: 'hello'; v: 1; mode: 'sample' | 'account'; cheslyKey?: string; listen: 'always' | 'hold'; zone: string; picked?: string[] | 'all'; voices?: 'all' | 'mine'; arrived?: true }   // arrived: the sample inbox's first new message has already come to this lens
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
  | { t: 'hush' }                                  // no whispers for five minutes
  | { t: 'keep' };                                 // the wearer kept the card that is up: whoever it is about stays on the lens

export interface Person { name: string; network: string; chat: string; others: number }
export interface Bubble { from: string; mine: boolean; at: string; text: string }
export interface Source { from: string; network: string; at: string; text: string; mine: boolean; thread: Bubble[]; hit: number }   // thread: up to four messages of the chat in time order; the source message is thread[hit]

export type ServerEvent =
  | { t: 'ready'; v: 1; mode: 'sample' | 'account'; listen: 'always' | 'hold'; voices: 'all' | 'mine' }
  | { t: 'heard'; text: string; final: boolean }  // what the wearer said; the lens shows it only inside a catch
  | { t: 'catch'; kind: 'tell' | 'ask' | null }
  | { t: 'person'; person: Person }
  | { t: 'step'; step: 'finding' | 'reading' | 'further' | 'writing' }
  | { t: 'words'; text: string }                  // the line so far, cumulative
  | { t: 'draft'; id: string; person: Person; text: string }
  | { t: 'whisper'; asked: string }               // an answer nobody asked him for is on its way: its `words` follow, then `answer` with quiet
  | { t: 'answer'; text: string; person: Person | null; source: Source | null; quiet?: boolean }   // both null when the answer is not about one chat; quiet: a whisper
  | { t: 'notfound'; person: Person | null; name?: string }   // null: no person could be told from the line; name: the one it named, whom the inbox does not have
  | { t: 'sending'; id: string }
  | { t: 'sent'; id: string; at: string; sample: boolean }
  | { t: 'failed'; id: string; certain: boolean }
  | { t: 'dismiss'; why: 'not_for_fidget' | 'scratched' | 'dropped' | 'declined' }
  | { t: 'offrecord'; off: boolean }
  | { t: 'error'; kind: 'chesly_key' | 'chesly_plan' | 'chesly_down' | 'send_limit' | 'speech' | 'engine' | 'off'; retryIn?: number }
  | { t: 'incoming'; person: Person; message: Bubble; gist: string | null }       // a new message from someone picked; gist: one line, when the message is long
  | { t: 'chats'; people: Person[]; picked: string[] | 'all' }                    // the recent direct chats and who is picked, for the phone page
  | { t: 'wake' }                                 // his name alone: the lens does what a tap on a dark lens does, and who is waiting follows
  // the judge's scores for a line judged whole (his name, a request about messages, a question about the world, the same talk, a follow-up),
  // null when not asked; only when the server's SCORES is 1, for the bench
  | { t: 'judged'; named: number | null; for_fidget: number | null; answerable: number | null; same_talk: number | null; follows: number | null }
  | { t: 'renew' };                                // open a new session; this one is near its limits

const CHESLY_KEY = /^ck_live_\S{16,}$/;
const SAY_MAX = 300;
const PICKED_MAX = 50;
const CHAT_ID_MAX = 200;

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

function hello(m: Fields): ClientMessage | null {
  if (m.v !== PROTOCOL_VERSION) return null;
  if (m.mode !== 'sample' && m.mode !== 'account') return null;
  if (!isListen(m.listen)) return null;
  const zone = stringOf(m.zone, 1, 64);
  if (zone === null) return null;
  const picked = m.picked === undefined ? undefined : pickedOf(m.picked);
  if (picked === null) return null;
  if (m.voices !== undefined && !isVoices(m.voices)) return null;
  const pick = {
    ...(picked === undefined ? {} : { picked }),
    ...(m.voices === undefined ? {} : { voices: m.voices }),
    ...(m.arrived === true ? { arrived: true as const } : {}),
  };
  const key = typeof m.cheslyKey === 'string' && CHESLY_KEY.test(m.cheslyKey) ? m.cheslyKey : null;
  if (m.mode === 'account') {
    if (key === null) return null;
    return { t: 'hello', v: 1, mode: 'account', cheslyKey: key, listen: m.listen, zone, ...pick };
  }
  return { t: 'hello', v: 1, mode: 'sample', listen: m.listen, zone, ...pick };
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
    case 'hush':
      return { t: 'hush' };
    case 'keep':
      return { t: 'keep' };
    default:
      return null;
  }
}
