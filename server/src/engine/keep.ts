// Keeping a promise: the writer's reading made into a Pledge, with whose it is and the inbox's person, and no doubles.
// The same for a line heard and for a message sent or come in. Nothing here writes, changes or sends a message.

import type { Bubble, Person, Pledge } from '@fidget/shared';
import type { Inbox, InboxMessage, InboxPerson } from '../inbox/types';
import { noul, type Jev } from '../jev/client';
import { READS, againCheck, againKey, candidateNames, type PledgeCame } from '../jev/questions';
import type { Writer } from '../writer/claude';
import type { PromptMessage } from '../writer/prompts';
import { readPledge, sameSides, zoneIso } from './pledges';

export interface KeepDeps {
  inbox: Inbox; writer: Writer; jev: Jev; now: () => Date; zone: string; names: string[]; newId: () => string;
  open: () => Pledge[];        // the open promises the phone keeps, and those kept since it last said
}

/** Where a promise came from, and who the other person is when it is a message. */
export interface Source {
  from: Pledge['from'];
  wearer: boolean;             // the wearer said or wrote it
  other: InboxPerson | null;   // the chat of a message: the one it was sent to, or the one who sent it
  at: Date;                    // when it was said or written
}

function firstWord(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}

/** A name's words as two names are compared: accents dropped, in lower case. */
function wordsOf(name: string): string[] {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
}

/**
 * How closely a known name is the one written: 3 when it is written whole, 2 when the first word written is its first name, 1 when
 * another word written, of three letters or more, is one of its words, 0 when it only sounds like it.
 */
function closeness(known: string, written: string[]): number {
  const words = wordsOf(known);
  if (words.join(' ') === written.join(' ')) return 3;
  if (words[0] === written[0]) return 2;
  return written.some((w) => w.length >= 3 && words.includes(w)) ? 1 : 0;
}

/**
 * The inbox's person a name the promise writer wrote is, among the known names: those of `names` and the message's own person `own`.
 * A known name written so (whole, by its first name or by another of its words) or that sounds like it, as a tell matches a name, may
 * be it: the most closely written first, then `own`, then the most recent chat. So a sound-alike earlier in `names` never comes before
 * the name as written: "Sofia" finds Sofia Marin, and a Sophia only when the writer wrote one. The known names are the recent chats
 * only: when none is written as closely as the name can be (whole, or by its first name when it is one word), the inbox is searched
 * for the name as written, and a person found there whose name holds every word written, written more closely than every known name,
 * comes first (with no known name written so or sounding like it, one found whose words sound like it does).
 */
export async function personFor(inbox: Inbox, names: string[], name: string, own: InboxPerson | null = null): Promise<InboxPerson | null> {
  const written = wordsOf(name);
  if (written.length === 0) return null;
  const known = own && !names.includes(own.name) ? [own.name, ...names] : names;
  const alike = new Set(candidateNames(name, known));
  const ranked = known
    .map((full, i) => ({ full, i, close: closeness(full, written), isOwn: own !== null && full === own.name }))
    .filter((c) => c.close > 0 || alike.has(c.full))
    .sort((a, b) => b.close - a.close || Number(b.isOwn) - Number(a.isOwn) || a.i - b.i);
  const best = ranked[0]?.close ?? -1;
  if (best < (written.length > 1 ? 3 : 2)) {
    const beyond = await writtenCloser(inbox, name, written, best);
    if (beyond) return beyond;
  }
  for (const c of ranked) {
    if (c.isOwn && own) return own;
    const found = (await inbox.people(firstWord(c.full))).find((p) => p.name === c.full);
    if (found) return found;
  }
  return null;
}

/**
 * Whether a name holds every word written: each is one of its words, or a word of three letters or more that sounds like one, as a
 * tell matches a name ("Sofi" in Sofia Marin). A name that shares only the first word written ("Aunt Mary" for "Aunt Sofia", "Dr Jones"
 * for "Dr Smith") does not.
 */
function holdsAll(full: string, written: string[]): boolean {
  const words = wordsOf(full);
  return written.every((w) => words.includes(w) || candidateNames(w, [full]).length > 0);
}

/**
 * The person the inbox finds for the first word of a name as written whose name holds every word written, ranked as the known names
 * are, when written more closely than the closest known name `best`, or when no known name is written so or sounds like it (-1): the
 * most closely written, the inbox's own order among equals. A search that fails finds nobody.
 */
async function writtenCloser(inbox: Inbox, name: string, written: string[], best: number): Promise<InboxPerson | null> {
  let found: InboxPerson[];
  try {
    found = await inbox.people(firstWord(name));
  } catch {
    return null;
  }
  const closer = found
    .map((p) => ({ p, close: closeness(p.name, written) }))
    .filter((c) => holdsAll(c.p.name, written) && (c.close > best || best < 0));
  closer.sort((a, b) => b.close - a.close);
  return closer[0]?.p ?? null;
}

export function wirePerson(p: InboxPerson): Person {
  return { name: p.name, network: p.network, chat: p.chat, others: 0 };
}

/** The open promises a new one may be again: the judge's reading, a set of their ids; null when it failed. */
export type Again = Promise<Set<string> | null>;

/**
 * Asks the judge, for every open promise, whether what was just said or written is that promise again, however it is worded.
 * Asked beside the writer that reads the new promise, so it holds nothing up; it never rejects.
 */
export function againOf(d: Pick<KeepDeps, 'jev' | 'now' | 'zone'>, open: Pledge[], came: PledgeCame): Again {
  if (open.length === 0) return Promise.resolve(new Set<string>());
  const { state, questions } = againCheck(open, came, d.now(), d.zone);
  return d.jev.ask(state, questions).then(
    ({ answers }) => new Set(open.filter((p) => (noul(answers[againKey(p.id)]) ?? 0) >= READS.again).map((p) => p.id)),
    () => null,
  );
}

/** A promise read from the writer's lines: a new one to keep, or (again) the open one the judge read it as, said again. */
export interface Made { pledge: Pledge; again: boolean }

/**
 * The writer's four lines as a promise to keep, or null: when they parse badly, and when whose it is, as the writer read it, does
 * not fit who said it (another voice's or another person's message can only be owed to the wearer). When an open promise the same
 * way round and with the same person is one the judge read it as again, that open promise comes back, as said again (the newest,
 * when the judge read it as several). A judge that failed, or had not answered, keeps it as a new one.
 */
export async function makePledge(d: KeepDeps, raw: string, src: Source, again: Again): Promise<Made | null> {
  const r = readPledge(raw, d.now(), d.zone);
  if (!r) return null;
  const owed = r.owed === 'wearer';   // the writer's own line, never the first word of the promise (last-rules)
  if (!src.wearer && !owed) return null;
  // Whether a promise in a message is with that message's person is the writer's own reading too: its who: line says them, or
  // gives their name. Any name it gives is looked up as it is written, the message's person among the known names.
  const sameChat = src.other !== null && r.who !== null && /^them$/i.test(r.who);
  const person = sameChat ? src.other : r.who === null ? null : await personFor(d.inbox, d.names, r.who, src.other);
  const name = sameChat && src.other ? firstWord(src.other.name) : r.who;
  const pledge: Pledge = {
    id: d.newId(), text: r.text, mine: src.wearer && !owed, name, person: person ? wirePerson(person) : null, due: r.due,
    at: zoneIso(src.at.getTime(), d.zone), from: src.from,
  };
  const sides = d.open().filter((o) => sameSides(pledge, o));
  if (sides.length === 0) return { pledge, again: false };
  const same = await again;
  const repeated = same === null ? undefined : sides.filter((o) => same.has(o.id)).at(-1);
  return repeated ? { pledge: repeated, again: true } : { pledge, again: false };
}

/** The chat's newest messages before a message read for a promise, given to its writer to read it by: a resource bound. */
const CHAT_BEFORE = 6;

/**
 * A message read for a promise: one the wearer sent, or one that came in. id: its id in the chat, when known; answers: for one the
 * wearer sent, the message of theirs it answers, as its draft named it.
 */
export interface ReadMessage { from: 'sent' | 'message'; other: InboxPerson; text: string; at: Date; id?: string; answers?: Bubble | null }

/**
 * Reads a message the wearer sent, or one that came in, for a promise, with what its writer reads a time, a day or an "it" in it
 * by: one that came in, by the chat just before it; one sent, by the message of theirs it answers, when its draft named one. A sent
 * message is not given the chat: the chat's newest message may be one it does not answer, which its writer would read it as
 * answering. Any failure is null: it never shows.
 */
export async function pledgeInMessage(d: KeepDeps, m: ReadMessage, signal?: AbortSignal): Promise<Pledge | null> {
  const said = m.text.replace(/\s+/g, ' ').trim();
  if (said === '') return null;
  const again = againOf(d, d.open(), { from: m.from, person: m.other.name, said });
  const chat = m.from === 'message' ? await chatBefore(d.inbox, m) : [];
  const result = await d.writer.write({
    kind: 'pledge', said, voice: m.from === 'sent' ? 'wearer' : 'other', from: m.from, to: m.other.name, talk: [], now: d.now().toISOString(), names: d.names,
    ...(chat.length > 0 ? { chat } : {}), ...(m.answers ? { answers: promptOf(m.answers) } : {}),
  }, () => {}, signal);
  if (!result.ok) return null;
  const made = await makePledge(d, result.text, { from: m.from, wearer: m.from === 'sent', other: m.other, at: m.at }, again);
  return made && !made.again ? made.pledge : null;   // one said again is kept already
}

function promptOf(m: { from: string; text: string; at: string; mine: boolean }): PromptMessage {
  return { from: m.from, text: m.text, at: m.at, mine: m.mine };
}

/**
 * The chat's newest messages before this one, oldest first: those older than it in the chat as read, newest first; the newest read
 * when it is not among them. None when the chat cannot be read: the message is read on its own.
 */
async function chatBefore(inbox: Inbox, m: ReadMessage): Promise<PromptMessage[]> {
  let read: InboxMessage[];
  try {
    read = await inbox.messages(m.other.chat, CHAT_BEFORE + 1);
  } catch {
    return [];
  }
  const at = m.id === undefined ? -1 : read.findIndex((x) => x.id === m.id);
  return (at < 0 ? read : read.slice(at + 1)).slice(0, CHAT_BEFORE).reverse().map(promptOf);
}
