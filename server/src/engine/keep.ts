// Keeping a promise: the writer's reading made into a Pledge, with whose it is and the inbox's person, and no doubles.
// The same for a line heard and for a message sent or come in. Nothing here writes, changes or sends a message.

import type { Person, Pledge } from '@fidget/shared';
import type { Inbox, InboxPerson } from '../inbox/types';
import { noul, type Jev } from '../jev/client';
import { READS, againCheck, againKey, candidateNames, type PledgeCame } from '../jev/questions';
import type { Writer } from '../writer/claude';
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
 * the name as written: "Sofia" finds Sofia Marin, and a Sophia only when the writer wrote one.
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
  for (const c of ranked) {
    if (c.isOwn && own) return own;
    const found = (await inbox.people(firstWord(c.full))).find((p) => p.name === c.full);
    if (found) return found;
  }
  return null;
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

/**
 * The writer's four lines as a promise to keep, or null: when they parse badly, when whose it is, as the writer read it, does not
 * fit who said it (another voice's or another person's message can only be owed to the wearer), and when an open promise the same
 * way round and with the same person is one the judge read it as again. A judge that failed, or had not answered, keeps it.
 */
export async function makePledge(d: KeepDeps, raw: string, src: Source, again: Again): Promise<Pledge | null> {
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
  if (sides.length === 0) return pledge;
  const same = await again;
  return same !== null && sides.some((o) => same.has(o.id)) ? null : pledge;
}

/** Reads a message the wearer sent, or one that came in, for a promise. Any failure is null: it never shows. */
export async function pledgeInMessage(d: KeepDeps, from: 'sent' | 'message', other: InboxPerson, text: string, at: Date, signal?: AbortSignal): Promise<Pledge | null> {
  const said = text.replace(/\s+/g, ' ').trim();
  if (said === '') return null;
  const again = againOf(d, d.open(), { from, person: other.name, said });
  const result = await d.writer.write({
    kind: 'pledge', said, voice: from === 'sent' ? 'wearer' : 'other', from, to: other.name, talk: [], now: d.now().toISOString(), names: d.names,
  }, () => {}, signal);
  if (!result.ok) return null;
  return makePledge(d, result.text, { from, wearer: from === 'sent', other, at }, again);
}
