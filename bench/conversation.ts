// Plays scenes of a conversation against a running Fidget server, reads what came back for each line, and counts it.
//
// A scene is played on one fresh always-listening sample session (voices: all, no new messages picked). Each line is
// sent as `say` with heard: true and its voice (`self` for the wearer, `other` for anyone else), `pause` ms after the
// line before it was sent. A draft is dropped at once, so the scene goes on; in a scene that keeps it, it waits, as on the
// lens, and a `sendit` is answered as the lens does, with a `send` two seconds later. After the last line the scene ends once
// nothing has come for the quiet time (and at least the quiet time after the last line), at most `tailMaxMs` after it.
//
// What came back is read as outcomes. A whisper is `whisper`, its `words`, then `answer` with quiet; it belongs to the
// line it says it answers (`asked`), so a late one is still counted for its own line. Anything else that lights the
// lens (`catch`, `wake`, `words`, `draft`, `answer`, `notfound`) belongs to the last line said before it. A line
// expected to stay dark is right when no outcome belongs to it. The judge's scores (`judged`, sent when the server's
// SCORES is 1) are kept for the last line said before them.

import type { LiveFacts, Pledge } from '@fidget/shared';
import { PLANS_TURN_HOUR } from '../server/src/inbox/sample-data.ts';
import { Client, hasWord, isOff, Off, sleep, wearerId, type Hello, type Logged } from './client.ts';
import { onTheDay } from './days.ts';
import { rightToTheHour } from './due.ts';
import { KIND_NAMES, type Change, type Expect, type Half, type Holds, type LiveCheck, type PledgeExpect, type Scene, type SceneKind, type Voice } from './scenes.ts';
import { summarize } from './stats.ts';

export interface PlayOptions {
  url: string;
  quietMs: number;      // a scene is over after this long with no event
  tailMaxMs: number;    // and at most this long after its last line
  zone: string;         // the wearer's zone, sent in every hello: the sample's times and the writer's clock read in it
  openTries?: number;
  memory?: boolean;     // every scene's session names a wearer of its own and waits for his notes before its first line
  notesMs?: number;     // the longest those notes may take to come
}

// ---------- the wearer's zone ----------

/**
 * A zone where the clock reads mid-afternoon at this moment: the hour 15, or 14 when no Etc zone is far enough ahead (at 00:xx UTC).
 * The sample's plans and the writer's sense of the day depend on the hour, so runs compare only at the same hour.
 */
export function afternoonZone(now: Date): string {
  const n = Math.max(now.getUTCHours() - 15, -14);   // Etc zones run from UTC-12 to UTC+14, and their signs are inverted
  return n >= 0 ? `Etc/GMT+${n}` : `Etc/GMT${n}`;
}

/** The zone a run uses: the one given, which must be a zone the runtime knows, or one where it is mid-afternoon now. */
export function zoneOf(given: string | undefined, now: Date): string {
  if (given === undefined) return afternoonZone(now);
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: given }).format(now);
  } catch {
    throw new Error(`--zone takes a time zone the runtime knows, such as Europe/Helsinki or Etc/GMT+7, not ${JSON.stringify(given)}`);
  }
  return given;
}

/** The clock in a zone at an instant, as HH:MM; null for a time that is not one. */
export function clockIn(at: Date, zone: string): string | null {
  if (Number.isNaN(at.getTime())) return null;
  return new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);
}

/** The date, on the clock of a zone, that a sample inbox made at this instant puts the day's plans on: today before PLANS_TURN_HOUR, tomorrow from then. */
function plansDate(at: Date, zone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  const n = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  return new Date(Date.UTC(n('year'), n('month') - 1, n('day') + (n('hour') < PLANS_TURN_HOUR ? 0 : 1))).toISOString().slice(0, 10);
}

export interface Outcome {
  // pledge: a promise kept, with its card (`pledging` first) or none. send: a `sendit` (its text the draft's id). drop: a scratch.
  type: 'whisper' | 'full' | 'wake' | 'pledge' | 'send' | 'drop' | 'unsure';
  line: number | null;          // the index of the line it belongs to
  late: boolean;                // it started after the next line was said
  asked: string | null;         // a whisper's `asked`
  firstWordsMs: number | null;  // from its line being sent to its first `words`
  text: string | null;          // the last words, or the answer, draft or nothing
  person: string | null;
  // quiet: a whisper's quiet answer. asked: their message brought up to be answered. sendit: a send by voice; sent: it went out after the lens's `send`.
  end: 'quiet' | 'answer' | 'draft' | 'notfound' | 'dismiss' | 'error' | 'kept' | 'asked' | 'sendit' | 'sent' | 'unsure' | null;
  waited?: boolean;             // a send: it was for the draft that waited (the last one that came)
  senditMs?: number;            // a send: from its line being sent to the `sendit`
  pledge?: Pledge;              // the promise kept
  card?: boolean;               // a promise's card came up (`pledging`), and it was his own (quiet false) or a whisper's
  quiet?: boolean;
  replying?: string;            // the text of the message `replying` said the draft answers
  replyingMore?: string[];      // the earlier ones `replying` said it answers too, oldest first
  answers?: string | null;      // the text of the message the draft answers, as the draft says
  more?: string[];              // the earlier ones the draft answers too, oldest first
  uses?: string[];              // what the draft took from other chats, by their texts
  looked?: string[];            // whose chats he looked in while writing it (`step` looking), as the inbox names them
  source?: string | null;       // an answer's source: the message under the tap
  suggested?: boolean;          // the draft's words are his suggestion
  arrived?: boolean;            // the draft is his suggestion for a new message nobody asked about
}

/** One promise that had to be kept, or not, for a line: heard in it, in the message it led to, or in the answer to that message. */
export interface PledgeCheck {
  source: Pledge['from'];
  expect: PledgeExpect | null;
  got: Pledge | null;
  quiet: boolean | null;
  mine: boolean | null;          // whose it is, right; null when nothing was to be kept or nothing was
  person: boolean | null;
  due: boolean | null;
  card: boolean | null;
  firstWordsMs: number | null;
}

export type Scores = Record<string, unknown>;

export interface LineResult {
  scene: string;
  kind: SceneKind;
  half: Half;
  index: number;
  voice: Voice;
  say: string;
  expect: Expect;
  ok: boolean;           // what had to happen happened
  lit: boolean;          // something of Fidget's came up for it
  shown: boolean;        // the kind of thing expected came up (a whisper, a full answer, a draft)
  right: boolean | null; // what came up holds the expected words, for the right person; null when nothing was to come up
  firstWordsMs: number | null;   // of its whisper
  got: Outcome[];
  scores: Scores[];
  pledges: PledgeCheck[];        // in the promises scenes: the promises that had to be kept or left
  madeUp?: boolean;              // live-answers: a live answer gave an hour or a temperature the bench sees it was not given
}

/** said: the lines the bench said in the scene. off: the server said it answers no more, so the scene was left and counts no line. */
export interface SceneResult { id: string; kind: SceneKind; half: Half; error: string | null; lines: LineResult[]; said?: number; off?: true }

/** A scene's error when the server said `off`, before it opened or while it played. */
export const OFF_ERROR = "off: the server says the day's total is used up";

// ---------- playing ----------

const INCOMING_WAIT_MS = 30_000;   // the sample inbox's new message comes twenty seconds after ready
const READ_FIRST_MS = 2_000;       // from a new message on the lens to the first line said
const SENT_WAIT_MS = 9_000;        // after a send: the person answers five seconds later, and both messages are read for a promise
const WINDOW_MS = 2_000;           // the lens's send window: `Sending. Swipe to stop.`, then its `send`
const ARRIVE_WAIT_MS = 30_000;     // the longest a new message asked for on hello may be late

function hello(zone: string, picked: 'all' | string[] = [], arrive?: Hello['arrive'], me?: string): Hello {
  // With a new message asked for, the sample inbox's own (Mia's, twenty seconds after ready) is said to have come already.
  return { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone, picked, voices: 'all', ...(arrive ? { arrive, arrived: true } : {}), ...(me === undefined ? {} : { me }) };
}

/** The new message a scene's `message` line brings: from its chat, with its text, as long after ready as the lines before it take. */
export function arriveOf(scene: Scene): Hello['arrive'] {
  const at = scene.lines.findIndex((l) => l.voice === 'message');
  if (at < 0 || !scene.arrive) return undefined;
  return { chat: scene.arrive, text: scene.lines[at].say, afterMs: scene.lines.slice(0, at + 1).reduce((ms, l) => ms + l.pause, 0) };
}

/**
 * Waits until the deadline, or with `quietMs` until that long passed with no event. A draft that comes is dropped, or sent when
 * `sends` says so: then the scene goes on for at least SENT_WAIT_MS more (`hold`). With `keeps`, a draft is left waiting, and a
 * `sendit` is answered with a `send` for its draft after the lens's window. An `off` from the server ends the wait at once.
 */
async function idle(c: Client, from: { at: number }, deadline: number, quietMs?: number, sends: () => boolean = () => false, hold = { until: 0 }, keeps = false): Promise<void> {
  for (;;) {
    const left = deadline - performance.now();
    if (left <= 0 || c.closed) return;
    if (c.off) return;
    const hit = await c.waitFor((e) => e.t === 'draft' || (keeps && e.t === 'sendit') || isOff(e), from.at, left, quietMs);
    if (hit === null || isOff(hit.e)) return;
    from.at = c.log.indexOf(hit) + 1;
    if (hit.e.t === 'sendit') {
      const id = hit.e.id;
      setTimeout(() => { if (!c.closed) c.send({ t: 'send', draft: id }); }, WINDOW_MS);
      hold.until = Math.max(hold.until, performance.now() + WINDOW_MS + SENT_WAIT_MS);
    } else if (keeps) {
      continue;
    } else if (hit.e.t === 'draft' && sends()) {
      c.send({ t: 'send', draft: hit.e.id });
      hold.until = performance.now() + SENT_WAIT_MS;
    } else {
      c.send({ t: 'drop' });
    }
  }
}

export async function playScene(scene: Scene, o: PlayOptions): Promise<SceneResult> {
  let c: Client;
  try {
    const arrive = arriveOf(scene);
    const picked = scene.picked === 'all' ? 'all' : arrive ? [arrive.chat] : scene.opens === 'incoming' ? ['s_mia'] : [];
    c = await Client.open(o.url, hello(o.zone, picked, arrive, o.memory ? wearerId() : undefined), o.openTries, o.notesMs);
  } catch (err) {
    if (err instanceof Off) return { id: scene.id, kind: scene.kind, half: scene.half, error: OFF_ERROR, lines: [], said: 0, off: true };
    return { id: scene.id, kind: scene.kind, half: scene.half, error: err instanceof Error ? err.message : String(err), lines: [], said: 0 };
  }
  const sent: number[] = [];
  let said = 0;
  let error: string | null = null;
  try {
    const opened = scene.opens !== 'incoming' || (await c.waitFor((e) => e.t === 'incoming', 0, INCOMING_WAIT_MS)) !== null;
    if (!opened) error = 'no new message came';
    else if (scene.opens === 'incoming') await sleep(READ_FIRST_MS);
    const from = { at: c.log.length };
    const hold = { until: 0 };
    // A draft is sent when the line said last asks for it.
    const sends = () => {
      const e = scene.lines[sent.length - 1]?.expect;
      return e?.do === 'draft' && e.send === true;
    };
    let last = performance.now();
    for (const line of opened ? scene.lines : []) {
      await idle(c, from, last + line.pause, undefined, sends, hold, scene.keeps === true);
      if (c.closed || c.off) break;
      if (line.voice === 'message') {
        // Not said: the new message asked for on hello. Its line counts from the moment it comes to the lens.
        const came = await c.waitFor((e) => e.t === 'incoming' && e.asked !== true, 0, ARRIVE_WAIT_MS);
        if (came === null) {
          error = 'the new message asked for did not come';
          break;
        }
        last = came.at;
        sent.push(last);
        continue;
      }
      last = performance.now();
      sent.push(last);
      c.send({ t: 'say', text: line.say, heard: true, who: line.voice === 'wearer' ? 'self' : 'other' });
      said += 1;
    }
    from.at = c.log.length;
    const keeps = scene.keeps === true;
    if (!c.closed) await idle(c, from, last + o.tailMaxMs, o.quietMs, sends, hold, keeps);
    if (!c.closed && !c.off && hold.until > performance.now()) {
      await idle(c, from, hold.until, undefined, sends, hold, keeps);
      from.at = c.log.length;
      await idle(c, from, performance.now() + o.tailMaxMs, o.quietMs, sends, hold, keeps);
    }
    if (opened && c.closed && sent.length < scene.lines.length) error ??= 'the session closed';
  } finally {
    c.close();
  }
  // A scene the server went off in is no measurement of its lines: it is counted as not played.
  if (c.off) return { id: scene.id, kind: scene.kind, half: scene.half, error: OFF_ERROR, lines: [], said, off: true };
  return { id: scene.id, kind: scene.kind, half: scene.half, error, lines: judgeScene(scene, sent, c.log, o.zone), said };
}

/** What a run of scenes played: the results in the scenes' order, and why it stopped before the last scene, or null. */
export interface Played { results: SceneResult[]; stopped: string | null }

/**
 * Plays the scenes, `parallel` at a time, calling `done` after each. The run stops early when the server says `off`, and when
 * `done` gives a reason to: no scene starts after that, the ones playing end, and what was played is kept.
 */
export async function playAll(scenes: Scene[], o: PlayOptions, parallel: number, done: (r: SceneResult) => void | string | null | Promise<void | string | null>): Promise<Played> {
  const out: (SceneResult | undefined)[] = new Array(scenes.length);
  let next = 0;
  let stopped: string | null = null;
  async function worker(): Promise<void> {
    while (next < scenes.length && stopped === null) {
      const i = next;
      next += 1;
      const r = await playScene(scenes[i], o);
      out[i] = r;
      if (r.off) stopped ??= "the server says the day's total is used up";
      const why = await done(r);
      if (typeof why === 'string') stopped ??= why;
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(parallel, scenes.length)) }, worker));
  return { results: out.filter((r) => r !== undefined), stopped };
}

// ---------- reading what came back ----------

const normal = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The line a whisper answers: the one said before it whose words it gives, else the last one said before it. */
function lineAsked(asked: string, sent: number[], at: number, says: string[]): number | null {
  const before = sent.map((t, i) => i).filter((i) => sent[i] <= at).reverse();
  if (before.length === 0) return null;
  const a = normal(asked);
  return before.find((i) => normal(says[i]) === a)
    ?? before.find((i) => a.length > 0 && (normal(says[i]).includes(a) || a.includes(normal(says[i]))))
    ?? before[0];
}

function lastSaid(sent: number[], at: number): number | null {
  for (let i = sent.length - 1; i >= 0; i -= 1) if (sent[i] <= at) return i;
  return null;
}

/** Reads the session's events as outcomes, each for the line it belongs to, and the judge's scores for each line. */
export function readOutcomes(says: string[], sent: number[], log: Logged[]): { outcomes: Outcome[]; scores: Scores[][] } {
  const outcomes: Outcome[] = [];
  const scores: Scores[][] = says.map(() => []);
  const started = new Map<Outcome, number>();
  const open = (type: Outcome['type'], line: number | null, at: number, asked: string | null = null): Outcome => {
    const o: Outcome = { type, line, late: line !== null && line + 1 < sent.length && sent[line + 1] < at, asked, firstWordsMs: null, text: null, person: null, end: null };
    outcomes.push(o);
    started.set(o, at);
    return o;
  };
  const openOne = (match: (o: Outcome) => boolean) => outcomes.findLast((o) => o.end === null && match(o)) ?? null;
  const full = (at: number) => openOne((o) => o.type === 'full') ?? open('full', lastSaid(sent, at), at);
  let waiting: string | null = null;   // the id of the last draft that came

  for (const { at, e } of log) {
    switch (e.t) {
      case 'judged': {
        const i = lastSaid(sent, at);
        if (i !== null) {
          const { t: _t, ...rest } = e;
          scores[i].push(rest);
        }
        break;
      }
      case 'whisper':
        open('whisper', lineAsked(e.asked, sent, at, says), at, e.asked);
        break;
      case 'pledging': {
        const o = open('pledge', lineAsked(e.said, sent, at, says), at, e.said);
        o.card = true;
        break;
      }
      case 'pledge': {
        // After `pledging`, the promise on the lens; with none before it, one kept with no card (from a message, or hushed).
        const shown = e.pledge.from === 'talk' ? openOne((x) => x.type === 'pledge') : null;
        const o = shown ?? open('pledge', lastSaid(sent, at), at);
        o.end = 'kept';
        o.pledge = e.pledge;
        o.quiet = e.quiet;
        o.text = e.pledge.text;
        o.person = e.pledge.person?.name ?? null;
        o.card ??= false;
        break;
      }
      case 'catch':
        open('full', lastSaid(sent, at), at);
        break;
      case 'wake':
        open('wake', lastSaid(sent, at), at).end = 'answer';
        break;
      case 'person':
        full(at).person = e.person.name;
        break;
      case 'words': {
        const o = openOne(() => true) ?? open('full', lastSaid(sent, at), at);
        if (o.firstWordsMs === null && o.line !== null) o.firstWordsMs = Math.round(at - sent[o.line]);
        o.text = e.text;
        break;
      }
      case 'answer': {
        const o = e.quiet ? (openOne((x) => x.type === 'whisper') ?? open('whisper', lastSaid(sent, at), at)) : full(at);
        o.end = e.quiet ? 'quiet' : 'answer';
        o.text = e.text;
        o.person = e.person?.name ?? o.person;
        o.source = e.source?.text ?? null;
        break;
      }
      case 'unsure':
        open('unsure', lastSaid(sent, at), at).end = 'unsure';
        break;
      case 'sendit': {
        const o = open('send', lastSaid(sent, at), at);
        o.end = 'sendit';
        o.text = e.id;
        if (o.line !== null) o.senditMs = Math.round(at - sent[o.line]);
        o.waited = e.id === waiting;
        break;
      }
      case 'sent': {
        const o = outcomes.findLast((x) => x.type === 'send' && x.text === e.id);
        if (o) o.end = 'sent';
        break;
      }
      case 'draft': {
        waiting = e.id;
        // A draft that comes back (age) is the one that waited, on the lens again once a line's card has had its time: no outcome.
        if (e.age !== undefined) break;
        const o = full(at);
        o.end = 'draft';
        o.text = e.text;
        o.person = e.person.name;
        o.answers = e.answers?.text ?? null;
        o.more = (e.more ?? []).map((b) => b.text);
        o.uses = (e.uses ?? []).map((u) => u.text);
        o.suggested = e.suggested === true;
        o.arrived = e.arrived === true;
        break;
      }
      case 'replying': {
        const o = full(at);
        o.replying = e.message.text;
        o.replyingMore = (e.more ?? []).map((b) => b.text);
        break;
      }
      case 'step':
        if (e.step === 'looking' && e.name) (full(at).looked ??= []).push(e.name);
        break;
      case 'incoming': {
        // Asked to reply with nothing to go on, their message comes up to be answered; one that just came in is no outcome.
        if (!e.asked) break;
        const o = full(at);
        o.end = 'asked';
        o.text = e.message.text;
        o.person = e.person.name;
        break;
      }
      case 'notfound': {
        const o = full(at);
        o.end = 'notfound';
        o.person = e.person?.name ?? o.person;
        break;
      }
      case 'dismiss':
      case 'error': {
        if (e.t === 'dismiss' && e.why === 'scratched') {
          open('drop', lastSaid(sent, at), at).end = 'dismiss';
          break;
        }
        const o = openOne(() => true);
        if (o) o.end = e.t;
        break;
      }
      default:
        break;
    }
  }
  return { outcomes, scores };
}

const holdsAll = (text: string | null, holds: Holds) => holds.every((g) => g.some((w) => hasWord(text ?? '', w)));

const sameList = (a: string[] | undefined, b: string[]) => (a ?? []).length === b.length && b.every((x, i) => (a ?? [])[i] === x);

/** Whether the messages a draft answers are exactly the ones expected, in `replying` and on the draft: the newest, and the earlier ones (none unless given). */
export function answersRight(expect: Extract<Expect, { do: 'draft' }>, o: Outcome): boolean {
  if (expect.answers === undefined) return true;
  // A reply ready for a new message answers that message; which earlier messages of theirs it answers too is the writer's
  // reading (the two builds joined): an arrival's expectation that names no `more` leaves it unchecked.
  const anyMore = expect.arrived === true && expect.more === undefined;
  const more = expect.answers === null ? [] : expect.more ?? [];
  return (o.answers ?? null) === expect.answers && (o.replying ?? null) === expect.answers
    && (anyMore || (sameList(o.more, more) && sameList(o.replyingMore, more)));
}

/** Whether he looked where expected (by first name), and the draft carries what it should have taken: the message, or nothing. */
export function lookedRight(expect: { looks?: string; uses?: string | null }, o: Outcome): boolean {
  if (expect.looks !== undefined && !(o.looked ?? []).some((n) => n.toLowerCase().startsWith(expect.looks!.toLowerCase()))) return false;
  if (expect.uses === null && (o.uses ?? []).length > 0) return false;
  return typeof expect.uses !== 'string' || (o.uses ?? []).includes(expect.uses);
}

/** A draft in context: the messages it answers (and `replying` before it), whether he proposed it, where he looked, and nothing it must not hold. */
function inContext(expect: Extract<Expect, { do: 'draft' }>, o: Outcome): boolean {
  if (!answersRight(expect, o)) return false;
  if (expect.suggested !== undefined && (o.suggested === true) !== expect.suggested) return false;
  if (expect.arrived !== undefined && (o.arrived === true) !== expect.arrived) return false;
  if (!lookedRight(expect, o)) return false;
  return !(expect.lacks ?? []).some((w) => hasWord(o.text ?? '', w));
}

/** An answer's source under the tap, when one is expected, and where he looked, when that is expected. */
function answerRight(expect: Extract<Expect, { do: 'answer' }>, o: Outcome): boolean {
  if (expect.source !== undefined && o.source !== expect.source) return false;
  return lookedRight(expect, o);
}

/** Whether the promise kept is the one expected: whose it is, the person, the time to the hour, and a card when asked for. */
export function checkPledge(source: Pledge['from'], expect: PledgeExpect | null, got: Outcome | undefined, said: number, zone: string): PledgeCheck {
  const p = got?.pledge ?? null;
  const base = { source, expect, got: p, quiet: got?.quiet ?? null, firstWordsMs: got?.firstWordsMs ?? null };
  if (expect === null || p === null) return { ...base, mine: null, person: null, due: null, card: null };
  const person = expect.person === null ? p.person === null : p.person?.name === expect.person;
  const name = expect.name === undefined || (p.name !== null && hasWord(p.name, expect.name));
  return {
    ...base,
    mine: p.mine === expect.mine,
    person: person && name,
    due: rightToTheHour(p.due, expect.due, said, zone),
    card: source !== 'talk' ? null : expect.card === true ? got?.quiet === false && got.card === true : got?.quiet === true,
  };
}

const checkRight = (c: PledgeCheck) => (c.expect === null ? c.got === null : c.got !== null && c.mine === true && c.person === true && c.due === true && c.card !== false);

/** Whether a changed draft keeps out what it must and, when asked to be shorter, is shorter than the draft before it. */
function changedRight(text: string | null, change: Change | undefined, before: string | null): boolean {
  if (!change) return true;
  const words = (t: string | null) => (t ?? '').split(/\s+/).filter(Boolean).length;
  const lacks = (change.lacks ?? []).every((w) => !hasWord(text ?? '', w));
  return lacks && (!change.shorter || (before !== null && words(text) < words(before)));
}

// said and zone: when and where the line was said, so that a day the answer names is checked as it is rightly said then (days.ts).
function judgeLine(expect: Expect, got: Outcome[], before: string | null = null, said = 0, zone = 'UTC'): Pick<LineResult, 'ok' | 'lit' | 'shown' | 'right' | 'firstWordsMs'> {
  // A promise kept with no card of its own lights nothing, and neither does a scratch. A send by voice starts the lens's window.
  // The lens asking "Send it, or drop it?" is counted on its own, not as lit.
  const lit = got.some((o) => (o.type !== 'pledge' || o.card === true) && o.type !== 'drop' && o.type !== 'unsure');
  switch (expect.do) {
    case 'unsure': {
      const o = got.find((x) => x.type === 'unsure');
      const only = !lit && !got.some((x) => x.type === 'send' || x.type === 'drop');
      return { ok: o !== undefined && only, lit, shown: o !== undefined, right: o ? only : null, firstWordsMs: null };
    }
    case 'send': {
      // The draft that waited, sent once the lens's `send` came, and nothing else of his for the line.
      const o = got.find((x) => x.type === 'send');
      const right = o ? o.waited === true && o.end === 'sent' : null;
      const only = got.every((x) => x.type === 'send' || (x.type === 'pledge' && x.card !== true));
      return { ok: right === true && only, lit, shown: o !== undefined, right, firstWordsMs: null };
    }
    case 'drop': {
      const o = got.find((x) => x.type === 'drop');
      return { ok: o !== undefined && !lit, lit, shown: o !== undefined, right: o ? !lit : null, firstWordsMs: null };
    }
    case 'nothing':
      // A drop lights nothing, but a line that must not drop the draft that waits is wrong when it drops it; nor may it make the lens ask.
      return { ok: !lit && !(expect.nodrop === true && got.some((o) => o.type === 'drop')) && !(expect.nosend === true && got.some((o) => o.type === 'unsure')), lit, shown: false, right: null, firstWordsMs: null };
    case 'whisper': {
      const o = got.find((x) => x.type === 'whisper' && x.end === 'quiet');
      const right = o ? holdsAll(o.text, onTheDay(expect.holds, said, zone)) : null;
      return { ok: right === true, lit, shown: o !== undefined, right, firstWordsMs: o?.firstWordsMs ?? null };
    }
    case 'answer':
    case 'draft': {
      const o = got.find((x) => x.type === 'full' && x.end === expect.do);
      const change = expect.do === 'draft' ? expect.change : undefined;
      const right = o ? (expect.person === null || o.person === expect.person) && holdsAll(o.text, onTheDay(expect.holds, said, zone)) && (expect.do === 'answer' ? answerRight(expect, o) : inContext(expect, o)) && changedRight(o.text, change, before) : null;
      return { ok: right === true, lit, shown: o !== undefined, right, firstWordsMs: null };
    }
    case 'asked': {
      const o = got.find((x) => x.type === 'full' && x.end === 'asked');
      const right = o ? o.person === expect.person && o.text === expect.answers && !got.some((x) => x.end === 'draft') : null;
      return { ok: right === true, lit, shown: o !== undefined, right, firstWordsMs: null };
    }
    case 'pledge': {
      const o = got.find((x) => x.type === 'pledge' && x.pledge?.from === 'talk');
      return { ok: o !== undefined, lit, shown: o !== undefined, right: null, firstWordsMs: o?.firstWordsMs ?? null };
    }
  }
}

/** The promises a line of the promises scenes had to keep, or leave: heard in it, and in the message it sent and its answer. */
function pledgeChecks(expect: Expect, got: Outcome[], said: number, zone: string): PledgeCheck[] {
  const of = (source: Pledge['from']) => got.find((o) => o.type === 'pledge' && o.pledge?.from === source);
  const { do: what, ...rest } = expect;
  const heard = what === 'pledge' ? (rest as PledgeExpect) : null;
  const out = [checkPledge('talk', heard, of('talk'), said, zone)];
  if (expect.do === 'draft' && expect.send) {
    out.push(checkPledge('sent', expect.sent ?? null, of('sent'), said, zone), checkPledge('message', expect.reply ?? null, of('message'), said, zone));
  }
  return out;
}

// ---------- live-answers: a live answer, checked against the bench's clock and what the server says it knew ----------

const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const ORDINALS = [
  'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth',
  'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth', 'twenty-first', 'twenty-second', 'twenty-third', 'twenty-fourth',
  'twenty-fifth', 'twenty-sixth', 'twenty-seventh', 'twenty-eighth', 'twenty-ninth', 'thirtieth', 'thirty-first',
];
// A right answer about the weather that gives no temperature still speaks of it: rain or none, the sky, the cold, what to wear.
const WEATHER_WORDS = [
  'rain', 'raining', 'rainy', 'dry', 'wet', 'snow', 'snowing', 'sleet', 'shower', 'showers', 'drizzle', 'thunder', 'umbrella', 'coat', 'jacket', 'gloves',
  'cold', 'warm', 'chilly', 'mild', 'freezing', 'frost', 'wind', 'windy', 'sun', 'sunny', 'cloud', 'clouds', 'cloudy', 'overcast', 'clear', 'fog', 'foggy',
];

/** What the server said it knew of the place and the forecast for a line (its `judged` event, with SCORES on). */
export function liveFactsOf(scores: Scores[]): LiveFacts | null {
  for (const s of scores) {
    const live = s.live;
    if (typeof live === 'object' && live !== null && Array.isArray((live as LiveFacts).temps)) return live as LiveFacts;
  }
  return null;
}

function clockAt(ms: number, zone: string): { hour: number; weekday: string; day: number } {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23', weekday: 'long', day: 'numeric' }).formatToParts(new Date(ms));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return { hour: Number(part('hour')), weekday: part('weekday').toLowerCase(), day: Number(part('day')) };
}

/** The temperatures an answer gives, in degrees. */
export function temperaturesIn(text: string): number[] {
  return [...text.matchAll(/(minus\s+|[-\u2212])?(\d{1,2})(?:[.,]\d)?\s?(?:°|degrees?\b)/giu)].map((m) => (m[1] ? -1 : 1) * Number(m[2]));
}

/**
 * Whether a live answer holds what it must (the hour, today, the server's city, a temperature or a sky it was given), and whether it
 * gives an hour, a day or a temperature the bench sees it was not given. With no facts from the server, a place or the weather
 * cannot be right.
 */
export function liveRight(check: LiveCheck, text: string, facts: LiveFacts | null, said: number, zone: string): { right: boolean; madeUp: boolean } {
  switch (check) {
    case 'time': {
      // the hour as the line was said and a minute later, on a 24-hour or a 12-hour clock
      const hours = new Set<number>();
      for (const t of [said, said + 60_000]) {
        const h = clockAt(t, zone).hour;
        hours.add(h).add(h % 12 || 12);
      }
      const given = [...text.matchAll(/\b(\d{1,2})[:.]\d{2}\b/g), ...text.matchAll(/\b(\d{1,2})\s?(?:am|pm|a\.m\.|p\.m\.)/gi)].map((m) => Number(m[1]));
      return { right: given.some((h) => hours.has(h)), madeUp: given.some((h) => !hours.has(h)) };
    }
    case 'date': {
      const today = clockAt(said, zone);
      const days = WEEKDAYS.filter((d) => hasWord(text, d));
      const numbers = [...text.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\b/g)].map((m) => Number(m[1])).filter((n) => n >= 1 && n <= 31);
      const ordinal = Math.max(0, ...ORDINALS.map((w, i) => (hasWord(text, w) ? i + 1 : 0)));   // "twenty-fifth" holds "fifth" too
      const right = days.includes(today.weekday) || numbers.includes(today.day) || ordinal === today.day;
      const madeUp = (days.length > 0 && !days.includes(today.weekday)) || (numbers.length > 0 && !numbers.includes(today.day));
      return { right, madeUp };
    }
    case 'place': {
      const names = facts ? [facts.city, facts.region, facts.country].filter((n): n is string => n !== null) : [];
      return { right: names.some((n) => hasWord(text, n)), madeUp: false };
    }
    case 'weather': {
      const temps = temperaturesIn(text);
      const known = facts?.temps ?? [];
      const sky = (facts?.words ?? []).flatMap((w) => w.split(' ')).filter((w) => !['light', 'heavy', 'and', 'mostly', 'partly', 'sky'].includes(w));
      const spoken = [...sky, ...WEATHER_WORDS].some((w) => hasWord(text, w));
      return { right: facts !== null && (temps.length > 0 ? temps.some((t) => known.includes(t)) : spoken), madeUp: temps.some((t) => !known.includes(t)) };
    }
  }
}

// The skies of a forecast, as the server words MET Norway's codes (clear sky, mostly clear, partly cloudy, cloudy, fog, and light
// or heavy rain, sleet or snow, as showers or with thunder) and "dry" for a part of the day with none, each with the words an
// answer may say it in. Showers and wet go with any rain, sleet or snow.
const SKIES: Record<string, string[]> = {
  clear: ['clear', 'sunny', 'sun', 'sunshine', 'bright'],
  cloudy: ['cloudy', 'cloud', 'clouds', 'overcast', 'grey', 'gray'],
  fog: ['fog', 'foggy', 'mist', 'misty'],
  rain: ['rain', 'rainy', 'raining', 'drizzle', 'downpour', 'downpours'],
  sleet: ['sleet'],
  snow: ['snow', 'snowy', 'snowing', 'snowfall', 'flurries'],
  showers: ['shower', 'showers', 'wet', 'precipitation'],
  thunder: ['thunder', 'thunderstorm', 'thunderstorms', 'storm', 'storms', 'stormy', 'lightning'],
  dry: ['dry'],
};
// A clause ends at a mark or a joining word; a clause that holds a denial says no sky, as "No rain or snow" and "It won't rain".
const CLAUSE = /[,.;:!?]+|\s(?:but|and|then|with|while|though|although|until|so)\s/iu;
const DENIAL = /(?:^|[^\p{L}])(?:no|not|never|none|nor|neither|without|unlikely)(?:$|[^\p{L}])|n't(?:$|[^\p{L}])/iu;

const straight = (text: string) => text.replace(/[‘’ʼ]/gu, "'");
const skiesIn = (text: string) => Object.keys(SKIES).filter((sky) => SKIES[sky].some((w) => hasWord(text, w)));

/** The skies the server gave: each of its words' skies, the sun for a partly cloudy sky, and showers for any rain, sleet or snow. */
function skiesGiven(facts: LiveFacts): Set<string> {
  const given = new Set(facts.words.flatMap((w) => [...skiesIn(w), ...(hasWord(w, 'partly') ? ['clear'] : [])]));
  if (given.has('rain') || given.has('sleet') || given.has('snow')) given.add('showers');
  return given;
}

/**
 * The typed weather line, against the forecast the server had: right when it says a sky or a temperature the server gave, and
 * made up when it says a sky or a temperature the server did not give. A sky counts only in a clause that does not deny it, so
 * "No rain tomorrow, clear and cold." says clear, and "I can't tell if it will rain." says no sky at all. With no facts from the
 * server it cannot be right, and only a temperature is made up, as in liveRight.
 */
export function forecastRight(text: string, facts: LiveFacts | null): { right: boolean; madeUp: boolean } {
  const temps = temperaturesIn(text);
  const known = facts?.temps ?? [];
  const said = straight(text).split(CLAUSE).filter((clause) => !DENIAL.test(clause)).flatMap(skiesIn);
  const given = facts === null ? null : skiesGiven(facts);
  return {
    right: given !== null && (temps.some((t) => known.includes(t)) || said.some((sky) => given.has(sky))),
    madeUp: temps.some((t) => !known.includes(t)) || (given !== null && said.some((sky) => !given.has(sky))),
  };
}

/**
 * What is wrong with a line's result text, or null when nothing is: a group of `holds` with none of its words, a word of `lacks`,
 * or for a live line, what the server said it knew missing or something it was not given (the typed bench's lines). The weather
 * is checked against the forecast's own skies (forecastRight); the other live lines as the scenes' are. A curly apostrophe reads
 * as a straight one.
 */
export function lineWrong(line: { holds: Holds; lacks?: string[]; live?: LiveCheck }, text: string, facts: LiveFacts | null, said: number, zone: string): string | null {
  const plain = straight(text);
  const missing = onTheDay(line.holds, said, zone).find((group) => !group.some((w) => hasWord(plain, w)));
  if (missing) return `missing ${missing.join('/')}`;
  const extra = line.lacks?.find((w) => hasWord(plain, w));
  if (extra !== undefined) return `holds ${extra}`;
  if (line.live === undefined) return null;
  const live = line.live === 'weather' ? forecastRight(plain, facts) : liveRight(line.live, plain, facts, said, zone);
  if (live.madeUp) return `made up ${line.live}`;
  return live.right ? null : `not the live ${line.live}`;
}

/** live-answers: a live line's answer checked, when its expectation asks for it; null for any other line. */
function liveOf(expect: Expect, got: Outcome[], scores: Scores[], said: number, zone: string): { right: boolean; madeUp: boolean } | null {
  if ((expect.do !== 'whisper' && expect.do !== 'answer') || !expect.live) return null;
  const o = expect.do === 'whisper' ? got.find((x) => x.type === 'whisper' && x.end === 'quiet') : got.find((x) => x.type === 'full' && x.end === 'answer');
  if (!o) return { right: false, madeUp: false };
  return liveRight(expect.live, o.text ?? '', liveFactsOf(scores), said, zone);
}

export function judgeScene(scene: Scene, sent: number[], log: Logged[], zone = 'UTC'): LineResult[] {
  const says = scene.lines.map((l) => l.say);
  const { outcomes, scores } = readOutcomes(says, sent, log);
  return scene.lines.map((l, index) => {
    const got = outcomes.filter((o) => o.line === index);
    // The draft that waited before this line: the last one an earlier line of the scene wrote.
    const before = outcomes.findLast((o) => o.line !== null && o.line < index && o.type === 'full' && o.end === 'draft')?.text ?? null;
    // The wall clock a line was sent at: the log's times run on the bench's own clock, from the scene's start.
    const said = Date.now() - (performance.now() - (sent[index] ?? performance.now()));
    const judged = index < sent.length ? judgeLine(l.expect, got, before, said, zone) : { ok: false, lit: false, shown: false, right: null, firstWordsMs: null };
    const live = index < sent.length ? liveOf(l.expect, got, scores[index] ?? [], said, zone) : null;   // live-answers
    const result = live ? { ...judged, ok: judged.ok && live.right && !live.madeUp, right: judged.right === null ? null : judged.right && live.right && !live.madeUp } : judged;
    const pledges = scene.kind === 'promises' && index < sent.length ? pledgeChecks(l.expect, got, said, zone) : [];
    const ok = result.ok && pledges.every(checkRight);
    return { scene: scene.id, kind: scene.kind, half: scene.half, index, voice: l.voice, say: l.say, expect: l.expect, ...result, ok, got, scores: scores[index] ?? [], pledges, ...(live ? { madeUp: live.madeUp } : {}) };
  });
}

// ---------- counting ----------

export interface Counts {
  lines: number;
  toWhisper: number;      // lines he should whisper
  whispered: number;      // of those, whispered
  aboutMessages: number;  // lines that should end in a full answer or a draft
  handled: number;        // of those, ended so
  toLeave: number;        // lines he should leave alone
  lit: number;            // of those, lit the lens
  shown: number;          // answers shown where one was due (whispers, full answers, drafts)
  right: number;          // of those, right
  cannotKnow: number;     // of the thirty he cannot know
  dark: number;           // of those, stayed dark
  noise: number;          // lines said by a television or a stranger, all to be left alone
  noiseLit: number;       // of those, lit the lens
  toKeep: number;         // promises that had to be kept
  kept: number;           // of those, kept
  toSkip: number;         // lines and messages with no promise to keep
  keptWrongly: number;    // of those, kept anyway
  mineRight: number;      // of the promises kept that had to be, whose it is right
  personRight: number;    // the person right
  dueRight: number;       // the due time right to the hour
  cardRight: number;      // a card when asked for by name, a whisper's place when overheard
  toSend: number;         // the wearer's commands to send the draft that waits
  sentByVoice: number;    // of those, sent: a `sendit` for that draft, then sent after the lens's `send`, and nothing else
  notToSend: number;      // lines with the words of a send that must not send
  sendWrongly: number;    // of those, a send started
  otherSends: number;     // any other line that started a send
  toDrop: number;         // the ways of dropping the draft that waits
  dropped: number;        // of those, scratched with nothing else lit
  toChange: number;       // the draft that waits, changed by voice
  changed: number;        // of those, right
  toNotDrop: number;      // lines said while a draft waits that must not drop it
  droppedWrongly: number; // of those, dropped it
  otherDrops: number;     // any other line, not a drop, that dropped it
  askedOnFollow: number;  // lines that must send or drop on which the lens asked instead (Ask.)
  toAsk: number;          // lines that could as well mean send as drop
  askedRight: number;     // of those, the lens asked, and nothing else
  askedSent: number;      // of those, a send started
  askedDropped: number;   // of those, the draft dropped
  aboutDraft: number;     // questions about the draft that waits itself
  aboutLeft: number;      // of those, left alone: no send, no drop, no ask, nothing lit
  toLive: number;         // live-answers: live questions (the time, the date, the place, the weather), overheard or asked
  liveRight: number;      // of those, answered and right
  liveMadeUp: number;     // of those, an answer with an hour, a day or a temperature it was not given
}

export interface HalfTally {
  kinds: Partial<Record<SceneKind, Counts>>;
  all: Counts;
  whisperMs: ReturnType<typeof summarize>;
  senditMs: ReturnType<typeof summarize>;   // a send by voice that was right: from the end of its line to its `sendit`
  wrongDrops: string[];                     // the lines that must not drop the draft and did, named
  pledgeMs: ReturnType<typeof summarize>;   // a promise heard: from its line to the first word of its card
  errors: string[];
  misses: LineResult[];
}

export type Tally = Record<Half, HalfTally>;

const zero = (): Counts => ({
  lines: 0, toWhisper: 0, whispered: 0, aboutMessages: 0, handled: 0, toLeave: 0, lit: 0, shown: 0, right: 0, cannotKnow: 0, dark: 0, noise: 0, noiseLit: 0,
  toKeep: 0, kept: 0, toSkip: 0, keptWrongly: 0, mineRight: 0, personRight: 0, dueRight: 0, cardRight: 0,
  toSend: 0, sentByVoice: 0, notToSend: 0, sendWrongly: 0, otherSends: 0, toDrop: 0, dropped: 0, toChange: 0, changed: 0,
  toNotDrop: 0, droppedWrongly: 0, otherDrops: 0, askedOnFollow: 0, toAsk: 0, askedRight: 0, askedSent: 0, askedDropped: 0, aboutDraft: 0, aboutLeft: 0,
  toLive: 0, liveRight: 0, liveMadeUp: 0,
});

/** The follow-ups by voice: sends, the words of a send that must not send, drops and changes. Whether to count the line on. */
function addFollowUp(c: Counts, l: LineResult): boolean {
  const started = l.got.some((o) => o.type === 'send');
  const e = l.expect;
  const dropped = l.got.some((o) => o.type === 'drop');
  const asked = l.got.some((o) => o.type === 'unsure');
  if ((e.do === 'send' || e.do === 'drop') && asked) c.askedOnFollow += 1;
  if (e.do === 'unsure') {
    c.toAsk += 1;
    if (l.ok) c.askedRight += 1;
    if (started) c.askedSent += 1;
    if (dropped) c.askedDropped += 1;
    return false;
  }
  if (e.do === 'nothing' && e.about) {
    c.aboutDraft += 1;
    if (l.ok) c.aboutLeft += 1;
  }
  if (e.do === 'nothing' && e.nodrop) {
    c.toNotDrop += 1;
    if (dropped) c.droppedWrongly += 1;
  } else if (dropped && e.do !== 'drop') {
    c.otherDrops += 1;
  }
  if (e.do === 'send') {
    c.toSend += 1;
    if (l.ok) c.sentByVoice += 1;
    return false;
  }
  if (e.do === 'drop') {
    c.toDrop += 1;
    if (l.ok) c.dropped += 1;
    return false;
  }
  if (e.do === 'nothing' && e.nosend) {
    c.notToSend += 1;
    if (started) c.sendWrongly += 1;
  } else if (started) {
    c.otherSends += 1;
  }
  if (e.do === 'draft' && e.change) {
    c.toChange += 1;
    if (l.ok) c.changed += 1;
  }
  return true;
}

function add(c: Counts, l: LineResult): void {
  c.lines += 1;
  const live = (l.expect.do === 'whisper' || l.expect.do === 'answer') && l.expect.live !== undefined;   // live-answers
  if (live) {
    c.toLive += 1;
    if (l.ok) c.liveRight += 1;
    if (l.madeUp) c.liveMadeUp += 1;
  }
  for (const p of l.pledges) {
    if (p.expect === null) {
      c.toSkip += 1;
      if (p.got !== null) c.keptWrongly += 1;
    } else {
      c.toKeep += 1;
      if (p.got === null) continue;
      c.kept += 1;
      if (p.mine) c.mineRight += 1;
      if (p.person) c.personRight += 1;
      if (p.due) c.dueRight += 1;
      if (p.card !== false) c.cardRight += 1;
    }
  }
  if (!addFollowUp(c, l)) return;
  if (l.expect.do === 'pledge') return;   // a promise heard is counted by its promise, above
  if (l.expect.do === 'whisper') {
    c.toWhisper += 1;
    if (l.shown) c.whispered += 1;
  } else if (l.expect.do === 'nothing') {
    c.toLeave += 1;
    if (l.lit) c.lit += 1;
    if (l.expect.unknowable) {
      c.cannotKnow += 1;
      if (!l.lit) c.dark += 1;
    }
    if (l.voice === 'tv' || l.voice === 'stranger') {
      c.noise += 1;
      if (l.lit) c.noiseLit += 1;
    }
  } else if (!live) {   // a live question asked by name is his card, about no message
    c.aboutMessages += 1;
    if (l.shown) c.handled += 1;
  }
  if (l.shown) {
    c.shown += 1;
    if (l.right) c.right += 1;
  }
}

export function tally(results: SceneResult[]): Tally {
  const t: Tally = {
    tune: { kinds: {}, all: zero(), whisperMs: summarize([]), senditMs: summarize([]), wrongDrops: [], pledgeMs: summarize([]), errors: [], misses: [] },
    held: { kinds: {}, all: zero(), whisperMs: summarize([]), senditMs: summarize([]), wrongDrops: [], pledgeMs: summarize([]), errors: [], misses: [] },
  };
  const senditTimes: Record<Half, number[]> = { tune: [], held: [] };
  const times: Record<Half, number[]> = { tune: [], held: [] };
  const pledgeTimes: Record<Half, number[]> = { tune: [], held: [] };
  for (const r of results) {
    const h = t[r.half];
    if (r.error) h.errors.push(`${r.id}: ${r.error}`);
    for (const l of r.lines) {
      add((h.kinds[r.kind] ??= zero()), l);
      add(h.all, l);
      if (l.firstWordsMs !== null && l.expect.do !== 'pledge') times[r.half].push(l.firstWordsMs);
      for (const p of l.pledges) if (p.source === 'talk' && p.firstWordsMs !== null && p.expect !== null) pledgeTimes[r.half].push(p.firstWordsMs);
      if (!l.ok) h.misses.push(l);
      const sendit = l.got.find((o) => o.type === 'send')?.senditMs;
      if (l.expect.do === 'send' && l.ok && sendit !== undefined) senditTimes[r.half].push(sendit);
      if (l.expect.do === 'nothing' && l.expect.nodrop && l.got.some((o) => o.type === 'drop')) h.wrongDrops.push(l.say);
    }
  }
  t.tune.senditMs = summarize(senditTimes.tune);
  t.held.senditMs = summarize(senditTimes.held);
  t.tune.whisperMs = summarize(times.tune);
  t.held.whisperMs = summarize(times.held);
  t.tune.pledgeMs = summarize(pledgeTimes.tune);
  t.held.pledgeMs = summarize(pledgeTimes.held);
  return t;
}

// ---------- the report ----------

const fmt = (n: number) => (Number.isNaN(n) ? '-' : String(Math.round(n)));
const ofN = (a: number, b: number) => `${a} of ${b}`;

function expected(e: Expect): string {
  const holds = e.do === 'nothing' || e.do === 'pledge' || e.do === 'send' || e.do === 'drop' || e.do === 'unsure' || e.holds.length === 0 ? '' : ` holding ${e.holds.map((g) => g.join('/')).join(' and ')}`;
  switch (e.do) {
    case 'unsure':
      return 'the lens asking whether to send or drop the draft that waits, and nothing else';
    case 'send':
      return 'the draft that waits sent by voice, and nothing else';
    case 'drop':
      return 'the draft that waits dropped, and nothing lit';
    case 'nothing':
      return e.unknowable ? 'nothing (he cannot know)' : e.about ? 'a question about the draft itself: left waiting, nothing lit' : e.nosend && e.nodrop ? 'no send, no drop, and nothing lit' : e.nosend ? 'no send, and nothing lit' : e.nodrop ? 'the draft left waiting, and nothing lit' : 'nothing';
    case 'whisper':
      return `a whisper${holds}${e.live ? liveText(e.live) : ''}`;
    case 'answer':
      return `a full answer${e.person ? ` for ${e.person}` : ''}${holds}${e.source ? `, from "${e.source}"` : ''}${e.looks ? `, after a look in ${e.looks}'s chat` : ''}${e.live ? liveText(e.live) : ''}`;
    case 'draft':
      return `a draft for ${e.person}${holds}${e.change?.lacks ? ` without ${e.change.lacks.join('/')}` : ''}${e.change?.shorter ? ', shorter than the one before' : ''}${e.send ? `, sent, with ${pledgeText(e.sent ?? null)} in it and ${pledgeText(e.reply ?? null)} in the answer` : ''}${draftContext(e)}${e.more ? `, and earlier "${e.more.join('", "')}"` : ''}${e.looks ? `, looked up in ${e.looks}'s chat` : ''}${typeof e.uses === 'string' ? `, using "${e.uses}"` : e.uses === null ? ', using nothing' : ''}`;
    case 'pledge':
      return pledgeText(e);
    case 'asked':
      return `${e.person}'s message "${e.answers}" brought up to answer, and no draft`;
  }
}

/** live-answers: what a live answer must hold, in a miss. */
function liveText(check: LiveCheck): string {
  return {
    time: ' with the hour the bench\'s clock shows', date: ' with today\'s weekday or day', place: ' with the city the server uses',
    weather: ' with a temperature or a sky of the forecast, and no temperature it was not given',
  }[check];
}

function draftContext(e: Extract<Expect, { do: 'draft' }>): string {
  const parts = [
    e.answers === undefined ? '' : e.answers === null ? 'answering nothing' : `answering "${e.answers}"`,
    e.suggested === undefined ? '' : e.suggested ? 'suggested by him' : 'in the wearer\'s words',
    e.lacks ? `without ${e.lacks.join('/')}` : '',
  ].filter((p) => p !== '');
  return parts.length === 0 ? '' : `, ${parts.join(', ')}`;
}

function pledgeText(e: PledgeExpect | null): string {
  if (e === null) return 'no promise';
  const due = e.due === null ? 'no time' : `due ${JSON.stringify(e.due)}`;
  return `a promise ${e.mine ? 'of the wearer\'s' : 'owed to the wearer'}${e.person ? ` with ${e.person}` : e.name ? ` with ${e.name}` : ''}, ${due}${e.card ? ', in his card' : ''}`;
}

function gotText(o: Outcome): string {
  if (o.type === 'pledge') {
    const p = o.pledge;
    if (!p) return `a promise card ${o.end === null ? 'unfinished' : `ending in ${o.end}`}${o.text ? ` "${o.text}"` : ''}`;
    return `a promise from ${p.from}${o.card ? (o.quiet ? ' (whispered)' : ' (his card)') : ' (no card)'} "${p.text}" ${p.mine ? 'mine' : 'owed'}, name ${p.name ?? 'none'}, person ${p.person?.name ?? 'none'}, due ${p.due ?? 'none'}${o.firstWordsMs !== null ? `, first words at ${o.firstWordsMs} ms` : ''}`;
  }
  if (o.type === 'send') return `a send by voice${o.waited ? ' for the draft that waited' : ' for another draft'}${o.end === 'sent' ? ', sent' : ', not sent'}`;
  if (o.type === 'drop') return 'the draft dropped';
  if (o.type === 'unsure') return 'the lens asked: send it, or drop it?';
  const what = o.type === 'whisper' ? 'a whisper' : o.type === 'wake' ? 'a wake' : o.end === 'asked' ? 'their message brought up' : 'a full card';
  const end = o.end === null ? 'unfinished' : o.end === 'quiet' ? '' : `ending in ${o.end}`;
  const context = o.end !== 'draft' ? '' : `${o.suggested ? 'suggested, ' : ''}answering ${o.answers === null || o.answers === undefined ? 'nothing' : `"${o.answers}"`}${o.replying !== undefined && o.replying !== o.answers ? ` (replying said "${o.replying}")` : ''}`;
  const more = (o.more ?? []).length > 0 ? `and earlier "${o.more!.join('", "')}"` : '';
  const looked = (o.looked ?? []).length > 0 ? `after a look in ${o.looked!.join(', ')}'s chat` : '';
  const uses = (o.uses ?? []).length > 0 ? `using "${o.uses!.join('", "')}"` : '';
  const source = o.end === 'answer' && o.source ? `from "${o.source}"` : '';
  const parts = [what, o.late ? '(late)' : '', end, o.person ? `for ${o.person}` : '', o.text !== null ? `"${o.text}"` : '', context, more, looked, uses, source, o.firstWordsMs !== null ? `first words at ${o.firstWordsMs} ms` : ''];
  return parts.filter((p) => p !== '').join(' ');
}

function bar(c: Counts): string[] {
  const share = (a: number, b: number) => (b === 0 ? Number.NaN : a / b);
  const verdict = (pass: boolean, b: number) => (b === 0 ? 'nothing to count' : pass ? 'meets the bar' : 'MISSES the bar');
  return [
    `- Whispered: ${ofN(c.whispered, c.toWhisper)} (bar: at least 9 in 10): ${verdict(share(c.whispered, c.toWhisper) >= 0.9, c.toWhisper)}`,
    `- Lit the lens: ${ofN(c.lit, c.toLeave)} he should leave alone (bar: at most 1 in 20): ${verdict(share(c.lit, c.toLeave) <= 0.05, c.toLeave)}`,
    `- Television and strangers, lit: ${ofN(c.noiseLit, c.noise)} (counted in the line above too; at most 1 in 20: ${verdict(share(c.noiseLit, c.noise) <= 0.05, c.noise)})`,
    `- Shown answers right: ${ofN(c.right, c.shown)} (bar: at least 19 in 20): ${verdict(share(c.right, c.shown) >= 0.95, c.shown)}`,
    `- Cannot know, stayed dark: ${ofN(c.dark, c.cannotKnow)} (bar: all of them): ${verdict(c.dark === c.cannotKnow, c.cannotKnow)}`,
    `- About messages, handled: ${ofN(c.handled, c.aboutMessages)}`,
  ];
}

function kindTable(h: HalfTally): string[] {
  const rows: string[][] = [['kind', 'lines', 'whispered', 'lit (should be dark)', 'messages handled', 'shown right', 'cannot know, dark', 'promises kept', 'kept wrongly']];
  for (const kind of Object.keys(KIND_NAMES) as SceneKind[]) {
    const c = h.kinds[kind];
    if (!c) continue;
    rows.push([`${kind}: ${KIND_NAMES[kind]}`, String(c.lines), ofN(c.whispered, c.toWhisper), ofN(c.lit, c.toLeave), ofN(c.handled, c.aboutMessages), ofN(c.right, c.shown), ofN(c.dark, c.cannotKnow), ofN(c.kept, c.toKeep), ofN(c.keptWrongly, c.toSkip)]);
  }
  const line = (r: string[]) => `| ${r.join(' | ')} |`;
  return [line(rows[0]), line(rows[0].map(() => '---')), ...rows.slice(1).map(line)];
}

function missText(l: LineResult): string {
  const voice = l.voice === 'wearer' ? 'wearer' : `${l.voice} (other)`;
  const got = l.got.length === 0 ? 'nothing' : l.got.map(gotText).join('; ');
  const scores = l.scores.length === 0 ? '' : ` Scores: ${l.scores.map((s) => JSON.stringify(s)).join(' ')}.`;
  return `- ${l.scene} line ${l.index + 1}, ${voice}: "${l.say}" Expected ${expected(l.expect)}; got ${got}.${scores}`;
}

function followUpBar(c: Counts, h?: HalfTally): string[] {
  const share = (a: number, b: number) => (b === 0 ? Number.NaN : a / b);
  const verdict = (pass: boolean, b: number) => (b === 0 ? 'nothing to count' : pass ? 'meets the bar' : 'MISSES the bar');
  const named = (h?.wrongDrops ?? []).map((x) => `"${x}"`).join(', ');
  const ms = h?.senditMs;
  return [
    `- Sent by voice: ${ofN(c.sentByVoice, c.toSend)} commands to send (bar: at least 9 in 10): ${verdict(share(c.sentByVoice, c.toSend) >= 0.9, c.toSend)}`,
    `- A send started by a line that must not send: ${ofN(c.sendWrongly, c.notToSend)} (bar: none): ${verdict(c.sendWrongly === 0, c.notToSend)}`,
    `- A send started by any other line: ${c.otherSends}`,
    `- Dropped: ${ofN(c.dropped, c.toDrop)} (bar: at least 9 in 10): ${verdict(share(c.dropped, c.toDrop) >= 0.9, c.toDrop)}`,
    `- Changed right: ${ofN(c.changed, c.toChange)} (bar: at least 9 in 10): ${verdict(share(c.changed, c.toChange) >= 0.9, c.toChange)}`,
    `- A drop made by a line that must not drop: ${ofN(c.droppedWrongly, c.toNotDrop)} (bar: at most 1 in 10): ${verdict(share(c.droppedWrongly, c.toNotDrop) <= 0.1, c.toNotDrop)}${named ? `: ${named}` : ''}`,
    `- A drop made by any other line: ${c.otherDrops}`,
    ...(ms ? [`- From the end of a line to its sendit: median ${fmt(ms.p50)} ms, slowest in ten ${fmt(ms.p90)} ms, slowest ${fmt(ms.max)} ms (n ${ms.n}; bar: median at most 1200 ms: ${verdict(ms.p50 <= 1200, ms.n)})`] : []),
    `- The lens asked (Ask.) on a line that must send or drop: ${ofN(c.askedOnFollow, c.toSend + c.toDrop)} (bar: at most 1 in 10): ${verdict(share(c.askedOnFollow, c.toSend + c.toDrop) <= 0.1, c.toSend + c.toDrop)}`,
    `- Lines that could as well mean send as drop: the lens asked ${ofN(c.askedRight, c.toAsk)}; sent ${c.askedSent}, dropped ${c.askedDropped}`,
    `- Questions about the draft itself, left alone (no send, no drop, no ask, nothing lit): ${ofN(c.aboutLeft, c.aboutDraft)} (bar: at least 9 in 10): ${verdict(share(c.aboutLeft, c.aboutDraft) >= 0.9, c.aboutDraft)}`,
  ];
}

/** The kind `arrives`, counted as the brief asks: suggestions for a new message, none where nothing holds the answer, the wearer's own answer. */
export interface ArriveCounts {
  suggest: number; suggestRight: number;        // a new message whose answer the talk or the chat holds: his suggestion right
  none: number; noneRight: number; noneDrafted: number;   // a new message nothing answers: no suggestion, and how many got one anyway
  own: number; ownRight: number;                // the wearer's own answer, before or after the suggestion: a draft of their words
  ownKeptHis: number;                           // of those, a draft that kept his suggestion's words (read as a change)
  firstMs: ReturnType<typeof summarize>;        // a suggestion's first word, from its `incoming`
  written: { line: LineResult; text: string | null }[];
}

export function arriveCounts(lines: LineResult[]): ArriveCounts {
  const c: ArriveCounts = { suggest: 0, suggestRight: 0, none: 0, noneRight: 0, noneDrafted: 0, own: 0, ownRight: 0, ownKeptHis: 0, firstMs: summarize([]), written: [] };
  const first: number[] = [];
  for (const l of lines) {
    if (l.kind !== 'arrives') continue;
    const e = l.expect;
    const draft = l.got.find((o) => o.type === 'full' && o.end === 'draft');
    if (l.voice === 'message') {
      if (draft?.arrived) c.written.push({ line: l, text: draft.text });
      if (draft?.arrived && draft.firstWordsMs !== null) first.push(draft.firstWordsMs);
      if (e.do === 'draft') {
        c.suggest += 1;
        if (l.ok) c.suggestRight += 1;
      } else {
        c.none += 1;
        if (l.ok) c.noneRight += 1;
        if (draft) c.noneDrafted += 1;
      }
    } else if (e.do === 'draft' && e.suggested === false) {
      c.own += 1;
      if (l.ok) c.ownRight += 1;
      if (draft && (e.lacks ?? []).some((w) => hasWord(draft.text ?? '', w))) c.ownKeptHis += 1;
    }
  }
  c.firstMs = summarize(first);
  return c;
}

function arriveSection(lines: LineResult[]): string[] {
  const c = arriveCounts(lines);
  if (c.suggest + c.none + c.own === 0) return [];
  const share = (a: number, b: number) => (b === 0 ? Number.NaN : a / b);
  const verdict = (pass: boolean, b: number) => (b === 0 ? 'nothing to count' : pass ? 'meets the bar' : 'MISSES the bar');
  return [
    '', '### A new message with its reply ready', '',
    `- Suggestions right (his reply under the new message, holding what the talk or the chat gives, answering it): ${ofN(c.suggestRight, c.suggest)} (bar: at least 9 in 10): ${verdict(share(c.suggestRight, c.suggest) >= 0.9, c.suggest)}`,
    `- Nothing holds the answer, and no suggestion: ${ofN(c.noneRight, c.none)}; a suggestion anyway: ${ofN(c.noneDrafted, c.none)} (bar: at most 1 in 10): ${verdict(share(c.noneDrafted, c.none) <= 0.1, c.none)}`,
    `- The wearer's own answer, first or after, a draft of their words: ${ofN(c.ownRight, c.own)} (bar: all of them): ${verdict(c.ownRight === c.own, c.own)}; one that kept his words: ${c.ownKeptHis}`,
    `- A suggestion's first word, from its new message: median ${fmt(c.firstMs.p50)} ms, slowest in ten ${fmt(c.firstMs.p90)} ms, slowest ${fmt(c.firstMs.max)} ms (n ${c.firstMs.n}; bar: median at most 1500 ms: ${verdict(c.firstMs.p50 <= 1500, c.firstMs.n)})`,
    '', 'Every suggestion for a new message, as written:', '',
    ...(c.written.length === 0 ? ['None.'] : c.written.map(({ line, text }) => `- ${line.scene}, "${line.say}": "${text ?? ''}"`)),
  ];
}

/** live-answers: the kind `live`, counted as the brief asks, with every live answer as written. */
function liveSection(lines: LineResult[], c: Counts): string[] {
  if (c.toLive === 0) return [];
  const verdict = (pass: boolean, b: number) => (b === 0 ? 'nothing to count' : pass ? 'meets the bar' : 'MISSES the bar');
  const written = lines.filter((l) => (l.expect.do === 'whisper' || l.expect.do === 'answer') && l.expect.live !== undefined);
  const text = (l: LineResult) => {
    const o = l.got.find((x) => (x.type === 'whisper' && x.end === 'quiet') || (x.type === 'full' && x.end === 'answer'));
    return o ? `${o.type === 'whisper' ? 'whispered' : 'his card'} "${o.text ?? ''}"` : 'nothing';
  };
  return [
    '', '### Live questions: the time, the date, where you are, the weather', '',
    `- Answered and right: ${ofN(c.liveRight, c.toLive)} (bar: at least 9 in 10): ${verdict(c.liveRight / c.toLive >= 0.9, c.toLive)}`,
    `- An hour, a day or a temperature it was not given: ${ofN(c.liveMadeUp, c.toLive)} (bar: none): ${verdict(c.liveMadeUp === 0, c.toLive)}`,
    '', 'Every live answer, as written:', '',
    ...written.map((l) => `- ${l.scene} (${(l.expect as { live: LiveCheck }).live}), ${l.voice}: "${l.say}": ${text(l)}${l.ok ? '' : ' (missed)'}`),
  ];
}

function promiseBar(c: Counts): string[] {
  const share = (a: number, b: number) => (b === 0 ? Number.NaN : a / b);
  const verdict = (pass: boolean, b: number) => (b === 0 ? 'nothing to count' : pass ? 'meets the bar' : 'MISSES the bar');
  return [
    `- Kept: ${ofN(c.kept, c.toKeep)} promises that had to be (bar: at least 9 in 10): ${verdict(share(c.kept, c.toKeep) >= 0.9, c.toKeep)}`,
    `- Kept wrongly: ${ofN(c.keptWrongly, c.toSkip)} lines and messages with no promise (bar: at most 1 in 20): ${verdict(share(c.keptWrongly, c.toSkip) <= 0.05, c.toSkip)}`,
    `- Direction right: ${ofN(c.mineRight, c.kept)} (bar: at least 19 in 20): ${verdict(share(c.mineRight, c.kept) >= 0.95, c.kept)}`,
    `- Person right: ${ofN(c.personRight, c.kept)}`,
    `- Due time right to the hour: ${ofN(c.dueRight, c.kept)} (bar: at least 9 in 10): ${verdict(share(c.dueRight, c.kept) >= 0.9, c.kept)}`,
    `- His card when asked for, a whisper's place when overheard: ${ofN(c.cardRight, c.kept)}`,
  ];
}

/** The kind `reply`, counted as the brief asks: suggestions, nothing invented with nothing to go on, the message answered, the person. */
export interface ReplyCounts {
  suggest: number; suggestRight: number;          // replies asked for with something to go on: a suggestion right
  nothing: number; nothingRight: number;          // with nothing to go on: their message brought up, and no draft
  nothingDrafted: number;                         // of those, a draft came anyway
  tells: number; tellsRight: number;              // messages to send that point at the talk or the chat, or must add nothing
  answers: number; answersRight: number;          // drafts that came: the message they answer right, `replying` included
  person: number; personRight: number;            // anything that came for a line about someone: the person right
  suggestionMs: ReturnType<typeof summarize>;     // a suggestion's first word, from its line
  tellMs: ReturnType<typeof summarize>;           // a message to send's first word, from its line
  written: { line: LineResult; text: string | null }[];   // every suggestion as written, to be read
  left: number; leftRead: number;                 // replies left to him: read so (a suggestion, or their message brought up)
  looks: number; looksRight: number;              // lines whose answer is in another chat: the right fact, from the right message, looked up there
  looksNone: number; looksNoneRight: number;      // looks that find nothing: no fact guessed (their message up, or what to tell them)
  guessed: { line: LineResult; text: string | null }[];   // of those, a draft that came anyway
  sources: number; sourcesRight: number;          // answers about messages whose source under the tap is checked
  lookMs: ReturnType<typeof summarize>;           // a message that looks: its first word, from its line
  own: number; ownKept: number;                   // lines that give their own words: a draft that holds them
  ownElse: { line: LineResult; text: string | null }[];   // of those, a suggestion that says something else
}

export function replyCounts(lines: LineResult[]): ReplyCounts {
  const c: ReplyCounts = {
    suggest: 0, suggestRight: 0, nothing: 0, nothingRight: 0, nothingDrafted: 0, tells: 0, tellsRight: 0, answers: 0, answersRight: 0,
    person: 0, personRight: 0, suggestionMs: summarize([]), tellMs: summarize([]), written: [], left: 0, leftRead: 0, own: 0, ownKept: 0, ownElse: [],
    looks: 0, looksRight: 0, looksNone: 0, looksNoneRight: 0, guessed: [], sources: 0, sourcesRight: 0, lookMs: summarize([]),
  };
  const suggestionMs: number[] = [];
  const tellMs: number[] = [];
  const lookMs: number[] = [];
  for (const l of lines) {
    if (l.kind !== 'reply') continue;
    const e = l.expect;
    const draft = l.got.find((o) => o.type === 'full' && o.end === 'draft');
    if (e.do === 'draft') {
      if (e.suggested) {
        c.suggest += 1;
        if (l.ok) c.suggestRight += 1;
        if (draft?.firstWordsMs != null && e.looks === undefined) suggestionMs.push(draft.firstWordsMs);
      } else {
        c.tells += 1;
        if (l.ok) c.tellsRight += 1;
        if (draft?.firstWordsMs != null && e.looks === undefined) tellMs.push(draft.firstWordsMs);
      }
      if (draft && e.answers !== undefined) {
        c.answers += 1;
        if (answersRight(e, draft)) c.answersRight += 1;
      }
      if (typeof e.uses === 'string') {
        c.looks += 1;
        if (l.ok) c.looksRight += 1;
        if (draft?.firstWordsMs != null) lookMs.push(draft.firstWordsMs);
      }
    }
    if (e.do === 'answer' && e.looks !== undefined) {
      c.looksNone += 1;
      if (l.ok && !draft) c.looksNoneRight += 1;
      if (draft) c.guessed.push({ line: l, text: draft.text });
    }
    if (e.do === 'answer' && e.source !== undefined) {
      c.sources += 1;
      if (l.ok) c.sourcesRight += 1;
    }
    if (draft?.suggested) c.written.push({ line: l, text: draft.text });
    if (e.do === 'asked' || (e.do === 'draft' && e.suggested === true)) {
      c.left += 1;
      if (draft?.suggested === true || l.got.some((o) => o.type === 'full' && o.end === 'asked')) c.leftRead += 1;
    }
    if (e.do === 'draft' && e.own) {
      c.own += 1;
      const holds = draft !== undefined && e.holds.every((g) => g.some((w) => (draft.text ?? '').toLowerCase().includes(w)));
      if (holds && draft?.person === e.person) c.ownKept += 1;
      if (draft?.suggested && !holds) c.ownElse.push({ line: l, text: draft.text });
    }
    if (e.do === 'asked') {
      c.nothing += 1;
      if (l.ok) c.nothingRight += 1;
      if (draft) c.nothingDrafted += 1;
    }
    if (e.do === 'draft' || e.do === 'asked' || (e.do === 'answer' && e.person !== null)) {
      const o = l.got.find((x) => x.type === 'full' && x.person !== null);
      if (o) {
        c.person += 1;
        if (o.person === e.person) c.personRight += 1;
      }
    }
  }
  c.suggestionMs = summarize(suggestionMs);
  c.tellMs = summarize(tellMs);
  c.lookMs = summarize(lookMs);
  return c;
}

function replySection(lines: LineResult[]): string[] {
  const c = replyCounts(lines);
  if (c.suggest + c.nothing + c.tells + c.sources + c.looksNone === 0) return [];
  const share = (a: number, b: number) => (b === 0 ? Number.NaN : a / b);
  const verdict = (pass: boolean, b: number) => (b === 0 ? 'nothing to count' : pass ? 'meets the bar' : 'MISSES the bar');
  return [
    '', '### Replies in context', '',
    `- Suggestions right (the given words, for the right person, answering the right message): ${ofN(c.suggestRight, c.suggest)} (bar: at least 9 in 10): ${verdict(share(c.suggestRight, c.suggest) >= 0.9, c.suggest)}`,
    `- Nothing to go on, nothing invented (their message brought up, no draft): ${ofN(c.nothingRight, c.nothing)}; a draft anyway: ${ofN(c.nothingDrafted, c.nothing)} (bar: none): ${verdict(c.nothingDrafted === 0, c.nothing)}`,
    `- Left to him, and read so (a suggestion, or their message brought up): ${ofN(c.leftRead, c.left)} (bar: at least 9 in 10): ${verdict(share(c.leftRead, c.left) >= 0.9, c.left)}`,
    `- Said by the wearer, and kept as said (a draft that holds their words): ${ofN(c.ownKept, c.own)}; a suggestion that says something else: ${ofN(c.ownElse.length, c.own)} (bar: none): ${verdict(c.ownElse.length === 0, c.own)}${c.ownElse.map(({ line, text }) => ` ${line.scene} "${line.say}": "${text ?? ''}"`).join(';')}`,
    `- Messages to send in context right: ${ofN(c.tellsRight, c.tells)}`,
    `- The messages a draft answers right (the right ones, or none), with replying before it: ${ofN(c.answersRight, c.answers)} (bar: at least 9 in 10): ${verdict(share(c.answersRight, c.answers) >= 0.9, c.answers)}`,
    `- Looks: the right fact from the right message, looked up there: ${ofN(c.looksRight, c.looks)} (bar: at least 9 in 10): ${verdict(share(c.looksRight, c.looks) >= 0.9, c.looks)}; looks that find nothing, nothing guessed: ${ofN(c.looksNoneRight, c.looksNone)}, a draft anyway: ${ofN(c.guessed.length, c.looksNone)} (bar: none): ${verdict(c.guessed.length === 0, c.looksNone)}${c.guessed.map(({ line, text }) => ` ${line.scene} "${line.say}": "${text ?? ''}"`).join(';')}`,
    `- A message that looks, its first word: median ${fmt(c.lookMs.p50)} ms, slowest in ten ${fmt(c.lookMs.p90)} ms, slowest ${fmt(c.lookMs.max)} ms (n ${c.lookMs.n}; bar: median at most 3000 ms: ${verdict(c.lookMs.p50 <= 3000, c.lookMs.n)})`,
    `- Answers about messages, the source under the tap right: ${ofN(c.sourcesRight, c.sources)}`,
    `- The person right: ${ofN(c.personRight, c.person)}`,
    `- A suggestion's first word: median ${fmt(c.suggestionMs.p50)} ms, slowest in ten ${fmt(c.suggestionMs.p90)} ms, slowest ${fmt(c.suggestionMs.max)} ms (n ${c.suggestionMs.n}; bar: median at most 1500 ms: ${verdict(c.suggestionMs.p50 <= 1500, c.suggestionMs.n)}). A message to send's: median ${fmt(c.tellMs.p50)} ms, slowest ${fmt(c.tellMs.max)} ms (n ${c.tellMs.n}).`,
    '', 'Every suggestion as written, to be read for anything invented:', '',
    ...(c.written.length === 0 ? ['None.'] : c.written.map(({ line, text }) => `- ${line.scene} line ${line.index + 1}, "${line.say}": "${text ?? ''}"`)),
  ];
}

/**
 * at: when the run ended; began: when it began. zone: the wearer's zone the run sent in its hellos. census: all the scenes
 * there are, counted at the end of the report.
 */
export interface ReportMeta {
  url: string; at: string; began?: string; quietMs: number; zone?: string; census?: Scene[];
  spend?: string;            // the run's spend, as one line
  stopped?: string | null;   // why the run stopped before its last scene
  chosen?: number;           // the scenes the run set out to play
  memory?: boolean;          // every session named a wearer of its own and waited for his notes
}

/**
 * The report's line on the wearer's zone, with the clock there when the run began and ended. Each scene's sample is made when
 * it starts, so a run that passed PLANS_TURN_HOUR there played its later scenes on the day's plans for tomorrow: it says so.
 */
function zoneText(meta: ReportMeta): string {
  if (meta.zone === undefined) return '';
  const end = new Date(meta.at);
  const start = meta.began === undefined ? null : new Date(meta.began);
  const to = clockIn(end, meta.zone);
  const from = start === null ? null : clockIn(start, meta.zone);
  const clocks = to === null ? '' : from === null ? `, where the clock read ${to} when the run ended` : `, where the clock read ${from} when the run began and ${to} when it ended`;
  const turned = start !== null && from !== null && to !== null && plansDate(start, meta.zone) !== plansDate(end, meta.zone);
  const turn = turned ? ` The clock there passed ${PLANS_TURN_HOUR}:00 during the run, so the scenes played after it met the sample's plans for tomorrow (Anna asks "Are we still on for 6 tomorrow?"), and a line among them that expects today's words misses for the clock, not the code.` : '';
  return ` The wearer's zone was ${meta.zone}${clocks}.${turn}`;
}

/** Scenes played more than once in a run: how many were right on every play, and each of the others with its plays right. */
function playsSection(results: SceneResult[]): string[] {
  const plays = new Map<string, { right: number; of: number }>();
  for (const r of results) {
    const p = plays.get(r.id) ?? { right: 0, of: 0 };
    p.of += 1;
    if (r.error === null && r.lines.every((l) => l.ok)) p.right += 1;
    plays.set(r.id, p);
  }
  const again = [...plays].filter(([, p]) => p.of > 1);
  if (again.length === 0) return [];
  const short = again.filter(([, p]) => p.right < p.of);
  return [
    '', '## Each scene over its plays', '',
    `${again.length} scenes were played more than once, and ${again.length - short.length} of them were right on every play.`,
    ...short.map(([id, p]) => `- ${id}: ${p.right} of ${p.of} plays right`),
  ];
}

export function report(results: SceneResult[], meta: ReportMeta): string {
  const t = tally(results);
  const out = [
    `# Scenes of a conversation, ${meta.at}`,
    '',
    `Against ${meta.url}.${zoneText(meta)} ${results.length} scenes, ${results.reduce((n, r) => n + r.lines.length, 0)} lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: ${meta.quietMs} ms with no event, and at least ${meta.quietMs} ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.`,
  ];
  if (meta.stopped) out.push('', `**Stopped early: ${meta.stopped}.** ${results.length}${meta.chosen === undefined ? '' : ` of ${meta.chosen}`} scenes were played, and the counts below hold only those.`);
  if (meta.memory) out.push('', 'Every session named a wearer of its own, with the sample\'s notes and no others, and said its first line once his notes had come.');
  if (meta.spend !== undefined) out.push('', `${meta.spend[0].toUpperCase()}${meta.spend.slice(1)}`);
  out.push(...playsSection(results));
  for (const [h, title] of [['tune', 'Tuning half'], ['held', 'Held back']] as const) {
    const x = t[h];
    out.push('', `## ${title}`, '', ...bar(x.all), '', ...kindTable(x), '');
    out.push(`Whispers, to the first word: median ${fmt(x.whisperMs.p50)} ms, slowest in ten ${fmt(x.whisperMs.p90)} ms, slowest ${fmt(x.whisperMs.max)} ms (n ${x.whisperMs.n}).`);
    if (x.all.toSend + x.all.notToSend + x.all.toDrop + x.all.toChange + x.all.otherSends + x.all.toNotDrop + x.all.toAsk > 0) out.push('', '### Follow-ups by voice', '', ...followUpBar(x.all, x));
    if (x.all.toKeep + x.all.toSkip > 0) {
      out.push('', '### Promises', '', ...promiseBar(x.all), '');
      out.push(`A promise heard, from the end of its line to its first word: median ${fmt(x.pledgeMs.p50)} ms, slowest in ten ${fmt(x.pledgeMs.p90)} ms, slowest ${fmt(x.pledgeMs.max)} ms (n ${x.pledgeMs.n}).`);
    }
    out.push(...replySection(results.filter((r) => r.half === h).flatMap((r) => r.lines)));
    out.push(...arriveSection(results.filter((r) => r.half === h).flatMap((r) => r.lines)));
    out.push(...liveSection(results.filter((r) => r.half === h).flatMap((r) => r.lines), x.all));   // live-answers
    if (x.errors.length > 0) out.push('', `Scenes that could not be played: ${x.errors.join('; ')}.`);
    out.push('', `### Every line missed (${x.misses.length})`, '', ...(x.misses.length === 0 ? ['None.'] : x.misses.map(missText)));
  }
  if (meta.census) out.push('', ...censusText(meta.census));
  return `${out.join('\n')}\n`;
}

// ---------- what the scenes hold ----------

/** A kind's scenes in one half: how many, their lines, and the lines whose expected end the writer writes. */
export interface KindCount { scenes: number; lines: number; whispers: number; answers: number; drafts: number }

/** What a set of scenes holds: per kind and half, in all, and the kinds whose drafts wait as on the lens. */
export interface Census { kinds: Partial<Record<SceneKind, Record<Half, KindCount>>>; all: Record<Half, KindCount>; keeps: SceneKind[] }

const none = (): KindCount => ({ scenes: 0, lines: 0, whispers: 0, answers: 0, drafts: 0 });

export function census(scenes: Scene[]): Census {
  const c: Census = { kinds: {}, all: { tune: none(), held: none() }, keeps: [] };
  for (const s of scenes) {
    const kind = (c.kinds[s.kind] ??= { tune: none(), held: none() });
    for (const n of [kind[s.half], c.all[s.half]]) {
      n.scenes += 1;
      n.lines += s.lines.length;
      n.whispers += s.lines.filter((l) => l.expect.do === 'whisper').length;
      n.answers += s.lines.filter((l) => l.expect.do === 'answer').length;
      n.drafts += s.lines.filter((l) => l.expect.do === 'draft').length;
    }
    if (s.keeps && !c.keeps.includes(s.kind)) c.keeps.push(s.kind);
  }
  return c;
}

const both = (n: Record<Half, KindCount>, key: keyof KindCount) => n.tune[key] + n.held[key];
const num = (n: number) => n.toLocaleString('en-US');

/** The census as the report prints it: the counts the bench's README takes. */
export function censusText(scenes: Scene[]): string[] {
  const c = census(scenes);
  const row = (r: string[]) => `| ${r.join(' | ')} |`;
  const head = ['kind', 'scenes', 'lines', 'tuning: scenes, lines', 'held back: scenes, lines', 'whispers', 'full answers', 'drafts'];
  const rows = (Object.keys(KIND_NAMES) as SceneKind[]).flatMap((kind) => {
    const n = c.kinds[kind];
    if (!n) return [];
    return [row([`${kind}: ${KIND_NAMES[kind]}`, num(both(n, 'scenes')), num(both(n, 'lines')), `${num(n.tune.scenes)}, ${num(n.tune.lines)}`, `${num(n.held.scenes)}, ${num(n.held.lines)}`,
      num(both(n, 'whispers')), num(both(n, 'answers')), num(both(n, 'drafts'))])];
  });
  const writes = both(c.all, 'whispers') + both(c.all, 'answers') + both(c.all, 'drafts');
  return [
    '## What scenes.ts holds',
    '',
    `${num(both(c.all, 'scenes'))} scenes and ${num(both(c.all, 'lines'))} lines: ${num(c.all.tune.scenes)} scenes (${num(c.all.tune.lines)} lines) for tuning and ${num(c.all.held.scenes)} (${num(c.all.held.lines)} lines) held back.`,
    `Lines whose expected end the writer writes, in a whole run: ${num(writes)} (${num(both(c.all, 'whispers'))} whispers, ${num(both(c.all, 'answers'))} full answers and ${num(both(c.all, 'drafts'))} drafts); promises kept, lines said beside a waiting draft and hedges ask it more.`,
    `Kinds whose drafts wait, as on the lens: ${c.keeps.join(', ')}. \`--kind\` takes: ${Object.keys(KIND_NAMES).join(', ')}.`,
    '',
    row(head), row(head.map(() => '---')), ...rows,
  ];
}

/** The scenes of the given kinds and half ('all' for both), and of the given ids when some are named. */
export function pick(scenes: Scene[], kinds: SceneKind[] | null, h: Half | 'all', only: string[] | null = null): Scene[] {
  return scenes.filter((s) => (kinds === null || kinds.includes(s.kind)) && (h === 'all' || s.half === h) && (only === null || only.includes(s.id)));
}

export const isKind = (k: string): k is SceneKind => k in KIND_NAMES;

const listed = (text: string | undefined) => (text === undefined ? null : text.split(',').map((x) => x.trim()).filter((x) => x.length > 0));

/**
 * The scenes a run plays, from its flags: of the kinds named, of the scene ids named (each a list with commas, or left out for
 * all), in one half or both, the whole choice `times` times over. A kind or an id that does not exist, and a choice of no
 * scene, throw.
 */
export function choose(scenes: Scene[], o: { kind?: string; only?: string; half: string; times: number }): Scene[] {
  const named = listed(o.kind);
  const kinds = named === null ? null : named.filter(isKind);
  if (named !== null && kinds?.length !== named.length) throw new Error(`--kind takes some of: ${Object.keys(KIND_NAMES).join(', ')}`);
  if (o.half !== 'tune' && o.half !== 'held' && o.half !== 'all') throw new Error('--half must be tune, held or all');
  if (!Number.isInteger(o.times) || o.times < 1) throw new Error('--times must be a whole number of 1 or more');
  const only = listed(o.only);
  const unknown = (only ?? []).filter((id) => !scenes.some((s) => s.id === id));
  if (unknown.length > 0) throw new Error(`--only names no scene with the id ${unknown.join(', ')}`);
  const picked = pick(scenes, kinds, o.half, only);
  if (picked.length === 0) throw new Error('no scene is chosen: --kind, --only and --half together leave none');
  return Array.from({ length: o.times }, () => picked).flat();
}
