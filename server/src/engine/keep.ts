// Keeping a promise: the writer's reading made into a Pledge, with whose it is and the inbox's person, and no doubles.
// The same for a line heard and for a message sent or come in. Nothing here writes, changes or sends a message.

import type { Person, Pledge } from '@fidget/shared';
import type { Inbox, InboxPerson } from '../inbox/types';
import { candidateNames } from '../jev/questions';
import type { Writer } from '../writer/claude';
import { owedForm, readPledge, sameAs, zoneIso } from './pledges';

export interface KeepDeps {
  inbox: Inbox; writer: Writer; now: () => Date; zone: string; names: string[]; newId: () => string;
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

/** The inbox's person a name means, matched as a tell matches one: the known names it sounds like, the most recent chat first. */
export async function personFor(inbox: Inbox, names: string[], name: string): Promise<InboxPerson | null> {
  for (const full of candidateNames(name, names)) {
    const found = (await inbox.people(firstWord(full))).find((p) => p.name === full);
    if (found) return found;
  }
  return null;
}

export function wirePerson(p: InboxPerson): Person {
  return { name: p.name, network: p.network, chat: p.chat, others: 0 };
}

/**
 * The writer's three lines as a promise to keep, or null: when they parse badly, when the way it is put does not fit who said it
 * (another voice's or another person's message can only be owed to the wearer), and when an open promise already says it.
 */
export async function makePledge(d: KeepDeps, raw: string, src: Source): Promise<Pledge | null> {
  const r = readPledge(raw, d.now(), d.zone);
  if (!r) return null;
  const owed = owedForm(r.text, r.who);
  if (!src.wearer && !owed) return null;
  const sameChat = src.other !== null && (r.who === null || candidateNames(r.who, [src.other.name]).length > 0);
  const person = sameChat ? src.other : r.who === null ? null : await personFor(d.inbox, d.names, r.who);
  const name = r.who ?? (sameChat && src.other ? firstWord(src.other.name) : null);
  const pledge: Pledge = {
    id: d.newId(), text: r.text, mine: src.wearer && !owed, name, person: person ? wirePerson(person) : null, due: r.due,
    at: zoneIso(src.at.getTime(), d.zone), from: src.from,
  };
  return d.open().some((o) => sameAs(pledge, o)) ? null : pledge;
}

/** Reads a message the wearer sent, or one that came in, for a promise. Any failure is null: it never shows. */
export async function pledgeInMessage(d: KeepDeps, from: 'sent' | 'message', other: InboxPerson, text: string, at: Date, signal?: AbortSignal): Promise<Pledge | null> {
  const said = text.replace(/\s+/g, ' ').trim();
  if (said === '') return null;
  const result = await d.writer.write({
    kind: 'pledge', said, voice: from === 'sent' ? 'wearer' : 'other', from, to: other.name, talk: [], now: d.now().toISOString(), names: d.names,
  }, () => {}, signal);
  if (!result.ok) return null;
  return makePledge(d, result.text, { from, wearer: from === 'sent', other, at });
}
