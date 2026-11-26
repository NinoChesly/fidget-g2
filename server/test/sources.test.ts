// The message under the tap is the one the writer names on its from: line, where a question goes is the judge's reading, and the
// person a promise is with is the promise writer's own who: line. No match of a name in anyone's words, the writer's own included,
// decides any of them; a name the promise writer wrote is only looked up.

import { describe, expect, it } from 'vitest';
import type { ServerEvent, Source } from '@fidget/shared';
import { makePledge, personFor } from '../src/engine/keep';
import { Turn, type TurnDeps, type TurnStart } from '../src/engine/turn';
import type { Inbox, InboxPerson } from '../src/inbox/types';
import { createWriter, type HeadKey } from '../src/writer/claude';
import { systemFor, userFor, type WriteJob } from '../src/writer/prompts';
import { claudeStreams, wrote, type ClaudeScript } from './fake-stream';
import {
  NAMES, NOW, ZONE, recorder, recordingInbox, scriptedJev, scriptedWriter,
  type InboxScript, type JevScript, type WriteScript,
} from './fakes';

type RigOptions = JevScript & InboxScript & { writes?: WriteScript[] };

function rig(opts: RigOptions) {
  const { events, emit } = recorder();
  const jev = scriptedJev(opts);
  const writer = scriptedWriter(opts.writes ?? {});
  const inbox = recordingInbox(() => NOW, opts);
  let n = 0;
  const deps: TurnDeps = { inbox, jev, writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => `d${++n}` };
  return { deps, events, writer, jev, inbox };
}

const start = (over: Partial<TurnStart> = {}): TurnStart => ({ held: true, lens: null, ...over });
/** A write whose from: line names this, then its answer. */
const from = (value: string, text: string): WriteScript => ({ words: [text], steps: [{ head: ['from', value] }] });

function answerOf(events: ServerEvent[]): { text: string; person: string | null; source: Source } {
  const e = events.at(-1);
  if (e?.t !== 'answer' || !e.source) throw new Error(`no answer with a source: ${e?.t}`);
  return { text: e.text, person: e.person?.chat ?? null, source: e.source };
}

// ---- what is new with one person ----

describe('what is new with one person: the tap opens the message the answer leads with', () => {
  const summaryJudge = { for_fidget: 0.95, verb: 'ask' as const, person: 's_sophia', about: 'summary' as const };

  it('puts the message the writer names by its number under the tap, as the writer saw it numbered', async () => {
    const r = rig({ judge: summaryJudge, writes: [from('5', 'Sophia says the lake is frozen, and her train gets in tomorrow.')] });
    await new Turn(r.deps, start()).final("What's new with Sophia?");
    const job = r.writer.jobs[0];
    if (job.kind !== 'summary') throw new Error(job.kind);
    expect(job.messages[4].text).toBe('The lake is frozen, it looks unreal');
    const { source } = answerOf(r.events);
    expect(source).toMatchObject({ from: 'Sophia Lind', text: 'The lake is frozen, it looks unreal', mine: false, hit: 2 });
    expect(source.thread.map((b) => b.text)).toEqual([
      'How are my plants doing?', 'Still alive, I watered them this morning', 'The lake is frozen, it looks unreal', 'Thanks again for looking after my place',
    ]);
  });

  it('opens one of the wearer\'s own messages when that is what the answer leads with', async () => {
    const r = rig({ judge: summaryJudge, writes: [from('12', "You told Sophia you'll meet her at the station.")] });
    await new Turn(r.deps, start()).final("What's new with Sophia?");
    expect(answerOf(r.events).source).toMatchObject({ text: "I'll meet you there", mine: true });
  });

  it('falls back to their newest message when the writer names none, names "none" or a number it was not given', async () => {
    for (const script of [{ words: ['Her train gets in tomorrow at 16:42.'] }, from('none', 'Her train gets in tomorrow.'), from('13', 'Her train gets in tomorrow.'), from('0', 'Her train.')]) {
      const r = rig({ judge: summaryJudge, writes: [script] });
      await new Turn(r.deps, start()).final("What's new with Sophia?");
      expect(answerOf(r.events).source, JSON.stringify(script)).toMatchObject({ text: 'My train gets in tomorrow at 16:42, platform 3', mine: false });
    }
  });

  it('reads the from: line of each write afresh: the next person on other() is not given the first one\'s number', async () => {
    const r = rig({ judge: { ...summaryJudge, person: 'none' }, writes: [from('5', 'Sophia says the lake is frozen.'), { words: ['Sofia wished you a nice weekend.'] }] });
    const turn = new Turn(r.deps, start());
    await turn.final("What's new with Sofia?");
    expect(answerOf(r.events).source.text).toBe('The lake is frozen, it looks unreal');
    await turn.other();
    expect(answerOf(r.events)).toMatchObject({ person: 's_sofia', source: { text: 'Great work, have a nice weekend' } });
  });
});

// ---- the inbox as a whole ----

describe('a question about the whole inbox: the tap opens the chat the answer leads with', () => {
  const inboxJudge = { for_fidget: 0.95, verb: 'ask' as const, person: 'none', about: 'inbox' as const };

  it('gives the answer the chat the writer names by its number, with their newest message under the tap', async () => {
    const r = rig({ judge: inboxJudge, writes: [from('5', 'Leo asks what you are bringing on Sunday; Mia asks if you are on your way.')] });
    const end = await new Turn(r.deps, start()).final('Who is waiting on me?');
    const job = r.writer.jobs[0];
    if (job.kind !== 'inbox') throw new Error(job.kind);
    expect(job.chats[4].name).toBe('Leo Salminen');
    const answer = answerOf(r.events);
    expect(answer.person).toBe('s_leo');
    expect(answer.source).toMatchObject({ from: 'Leo Salminen', text: 'What are you bringing on Sunday?', mine: false });
    expect(end).toMatchObject({ kind: 'answer', person: { chat: 's_leo' } });
  });

  it('goes by the number, not by the names the answer holds', async () => {
    const r = rig({ judge: inboxJudge, writes: [from('2', 'Mia is at the cafe, but Anna asks if six tonight still works.')] });
    await new Turn(r.deps, start()).final('What did I miss?');
    expect(answerOf(r.events)).toMatchObject({ person: 's_anna', source: { text: 'Are we still on for 6 tonight?' } });
  });

  it('falls back to the most recent chat when the writer names none, names "none" or a number it was not given', async () => {
    for (const script of [{ words: ['Leo and Jonas both ask about Sunday.'] }, from('none', 'Nobody has written today.'), from('7', 'Leo asks about Sunday.')]) {
      const r = rig({ judge: inboxJudge, writes: [script] });
      await new Turn(r.deps, start()).final('Who wrote to me today?');
      expect(answerOf(r.events), JSON.stringify(script)).toMatchObject({ person: 's_mia', source: { text: 'Are you on your way?' } });
    }
  });

  it('does the same for a tap on a dark lens, and still ends with what is due today', async () => {
    const due = [{ id: 'p1', text: 'Send Leo the deck.', mine: true, name: 'Leo', person: null, due: '2026-11-24T12:00:00+02:00', at: '2026-11-24T09:00:00+02:00', from: 'talk' as const }];
    const r = rig({ writes: [from('2', 'Anna asks if six tonight still works.')] });
    await new Turn({ ...r.deps, pledges: () => due }, start()).now();
    expect(answerOf(r.events)).toMatchObject({ text: 'Anna asks if six tonight still works. Due today: Send Leo the deck.', person: 's_anna', source: { text: 'Are we still on for 6 tonight?' } });
  });
});

// ---- a question about promises ----

describe('a question about promises goes where the judge\'s person pick says', () => {
  const at = '2026-11-24T09:00:00+02:00';
  const LEO_CHAT = { name: 'Leo Salminen', network: 'discord', chat: 's_leo', others: 0 };
  const toLeo = { id: 'p1', text: 'Send Leo the deck by Friday.', mine: true, name: 'Leo', person: LEO_CHAT, due: null, at, from: 'talk' as const };
  const fromAlex = { id: 'p2', text: 'Alex pays you back tomorrow.', mine: false, name: 'Alex', person: null, due: null, at, from: 'talk' as const };
  const promisesJudge = (person: string) => ({ for_fidget: 0.95, verb: 'ask' as const, person, about: 'promises' as const });
  const ask = async (line: string, person: string, open: unknown[], over: Partial<TurnStart> = {}, opts: RigOptions = {}) => {
    const r = rig({ judge: promisesJudge(person), scan: { 'Tickets were 38 euros each so you owe me 76': 0.95 }, writes: [{ words: ['Stub answer.'] }], ...opts });
    const end = await new Turn({ ...r.deps, pledges: () => open as never }, start(over)).final(line);
    return { ...r, end };
  };

  it('answers from the promises when the person the judge picked is someone an open promise is with', async () => {
    const r = await ask('What did I promise Leo?', 's_leo', [toLeo, fromAlex]);
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['promises']);
  });

  it('asks the chat of the person the judge picked when no open promise is with them ("How much do I owe Sophia?")', async () => {
    const r = await ask('How much do I owe Sophia for the tickets?', 's_sophia', [toLeo, fromAlex]);
    expect(r.writer.jobs[0]).toMatchObject({ kind: 'ask', who: 'Sophia Lind' });
    expect(r.end).toMatchObject({ kind: 'answer', person: { chat: 's_sophia' } });
  });

  it('goes by the chat of the person picked, never by a name the line and a promise share', async () => {
    const byName = { ...toLeo, person: null };   // a promise that holds the name Leo and no chat
    const r = await ask('What did I promise Leo?', 's_leo', [byName], {}, { scan: { "I'll bring snacks": 0.95 } });
    expect(r.writer.jobs[0]).toMatchObject({ kind: 'ask', who: 'Leo Salminen' });
  });

  it('answers from the promises when the judge picks nobody, a name the inbox does not have included, with no not-found card', async () => {
    for (const open of [[fromAlex], []]) {
      const r = await ask('What does Alex owe me?', 'none', open);
      expect(r.writer.jobs.map((j) => j.kind), JSON.stringify(open)).toEqual(['promises']);
      expect(r.events.some((e) => e.t === 'notfound')).toBe(false);
    }
    const all = await ask('What did I promise to do today?', 'none', [toLeo]);
    expect(all.writer.jobs.map((j) => j.kind)).toEqual(['promises']);
  });

  it('asks the chat of the person on the lens when the judge picks them for a line that names nobody ("What do I owe her?")', async () => {
    const sophia = (await rig({}).deps.inbox.recent(6)).find((p) => p.chat === 's_sophia') ?? null;
    const r = await ask('What do I owe her?', 's_sophia', [toLeo], { lens: sophia });
    expect(r.writer.jobs[0]).toMatchObject({ kind: 'ask', who: 'Sophia Lind' });
    const nobody = await ask('What do I owe her?', 'none', [toLeo], { lens: sophia });
    expect(nobody.writer.jobs.map((j) => j.kind)).toEqual(['promises']);
  });
});

// ---- a promise in a message, and the person it is with ----

describe('whether a promise in a message is with that message\'s person is the promise writer\'s own line', () => {
  const at = new Date('2026-11-24T16:00:00Z');
  async function kept(raw: string, from: 'sent' | 'message', chat: string) {
    const r = rig({});
    const other = (await r.deps.inbox.recent(6)).find((p) => p.chat === chat)!;
    let n = 0;
    const deps = { ...r.deps, newId: () => `p${++n}`, open: () => [] };
    return (await makePledge(deps, raw, { from, wearer: from === 'sent', other, at }, Promise.resolve(new Set<string>())))?.pledge ?? null;
  }

  it('keeps a promise whose who: line says them with the message\'s person, by their first name', async () => {
    const sent = await kept('Bring Anna the board game tonight.\nwho: them\ndue: 2026-11-24T18:00\nowed: them', 'sent', 's_anna');
    expect(sent).toMatchObject({ mine: true, name: 'Anna', person: { chat: 's_anna' }, from: 'sent' });
    const came = await kept('Anna brings your charger back tomorrow.\nwho: Them.\ndue: none\nowed: wearer', 'message', 's_anna');
    expect(came).toMatchObject({ mine: false, name: 'Anna', person: { chat: 's_anna' }, from: 'message' });
  });

  it('looks up anyone else it names by that name, even one that sounds like the message\'s person', async () => {
    const toSofia = await kept('Send Sophia the photos tomorrow.\nwho: Sophia\ndue: none\nowed: them', 'sent', 's_sofia');
    expect(toSofia).toMatchObject({ name: 'Sophia', person: { chat: 's_sophia' } });
    const leo = await kept('Leo drops off your drill on Friday.\nwho: Leo Salminen\ndue: none\nowed: wearer', 'message', 's_anna');
    expect(leo).toMatchObject({ mine: false, name: 'Leo Salminen', person: { chat: 's_leo' } });
  });

  it('keeps a promise with nobody named, and not said to be with them, with no person', async () => {
    const brother = await kept("Sophia's brother picks you up at the station tomorrow.\nwho: none\ndue: none\nowed: wearer", 'message', 's_sophia');
    expect(brother).toMatchObject({ mine: false, name: null, person: null });
  });

  it('asks the promise writer of a message, and only of a message, to write who: them for that person', () => {
    const job = (from: 'sent' | 'message' | 'talk'): WriteJob => ({
      kind: 'pledge', said: "I'll pay you back on Friday.", voice: from === 'message' ? 'other' : 'wearer', from, to: from === 'talk' ? null : 'Sophia Lind', talk: [], now: '2026-11-24T16:00:00Z', names: NAMES,
    });
    const line = 'When the promise is with «Sophia Lind» themselves, write who: them, whatever the message calls them.';
    expect(userFor(job('sent'), 'UTC')).toContain(line);
    expect(userFor(job('message'), 'UTC')).toContain(line);
    expect(userFor(job('talk'), 'UTC')).not.toContain('who: them');
  });
});

// ---- the person a name on the who: line is ----

describe('the person a promise\'s who: line names is the known name written so, before any that only sounds like it', () => {
  const at = new Date('2026-11-24T16:00:00Z');
  /** The sample's names with Sofia Marin before Sophia Lind: a lookup must not depend on which of the two comes first. */
  const SOFIA_FIRST = ['Mia Korhonen', 'Anna Virtanen', 'Sofia Marin', 'Jonas Berg', 'Leo Salminen', 'Sophia Lind'];
  const ORDERS = [NAMES, SOFIA_FIRST];
  async function kept(raw: string, from: 'sent' | 'message' | 'talk', chat: string | null, names: string[] = NAMES) {
    const r = rig({});
    const other = chat === null ? null : (await r.deps.inbox.recent(6)).find((p) => p.chat === chat)!;
    let n = 0;
    const deps = { ...r.deps, names, newId: () => `p${++n}`, open: () => [] };
    return (await makePledge(deps, raw, { from, wearer: from !== 'message', other, at }, Promise.resolve(new Set<string>())))?.pledge ?? null;
  }

  it('keeps a promise that names Sofia on her chat in Sophia\'s chat, and the other way round, whichever comes first in the names', async () => {
    for (const names of ORDERS) {
      const order = names.join(', ');
      expect(await kept('Send Sofia the slides tomorrow.\nwho: Sofia Marin\ndue: none\nowed: them', 'sent', 's_sophia', names), order)
        .toMatchObject({ name: 'Sofia Marin', person: { chat: 's_sofia' } });
      expect(await kept('Sofia sends you the report on Monday.\nwho: Sofia\ndue: none\nowed: wearer', 'message', 's_sophia', names), order)
        .toMatchObject({ name: 'Sofia', person: { chat: 's_sofia' } });
      expect(await kept('Send Sophia the photos tomorrow.\nwho: Sophia\ndue: none\nowed: them', 'sent', 's_sofia', names), order)
        .toMatchObject({ name: 'Sophia', person: { chat: 's_sophia' } });
      expect(await kept('Sophia brings the cake on Saturday.\nwho: Sophia Lind\ndue: none\nowed: wearer', 'message', 's_sofia', names), order)
        .toMatchObject({ name: 'Sophia Lind', person: { chat: 's_sophia' } });
    }
  });

  it('keeps a promise with the message\'s own person on their chat when the writer writes their name instead of them', async () => {
    for (const names of ORDERS) {
      const order = names.join(', ');
      expect(await kept('Send Sofia the report on Monday.\nwho: Sofia Marin\ndue: none\nowed: them', 'sent', 's_sofia', names), order)
        .toMatchObject({ name: 'Sofia Marin', person: { chat: 's_sofia' } });
      expect(await kept('Sofia sends you the slides tomorrow.\nwho: Sofia\ndue: none\nowed: wearer', 'message', 's_sofia', names), order)
        .toMatchObject({ person: { chat: 's_sofia' } });
      expect(await kept('Sophia sends you the photos tomorrow.\nwho: Sophia Lind\ndue: none\nowed: wearer', 'message', 's_sophia', names), order)
        .toMatchObject({ person: { chat: 's_sophia' } });
    }
    expect(await kept('Send Mia the photos tomorrow.\nwho: Mia Korhonen\ndue: none\nowed: them', 'sent', 's_mia')).toMatchObject({ person: { chat: 's_mia' } });
  });

  it('keeps the message\'s own person written by name on their chat even when the names the session holds leave them out', async () => {
    const withoutSofia = NAMES.filter((n) => n !== 'Sofia Marin');
    expect(await kept('Send Sofia the report on Monday.\nwho: Sofia Marin\ndue: none\nowed: them', 'sent', 's_sofia', withoutSofia))
      .toMatchObject({ person: { chat: 's_sofia' } });
    expect(await kept('Leo drops off your drill on Friday.\nwho: Leo Salminen\ndue: none\nowed: wearer', 'message', 's_leo', ['Mia Korhonen', 'Anna Virtanen']))
      .toMatchObject({ person: { chat: 's_leo' } });
  });

  it('takes the message\'s own person first among names written as closely, as a misspelling of either namesake', async () => {
    for (const names of ORDERS) {
      const order = names.join(', ');
      expect(await kept('Sofia sends you the slides tomorrow.\nwho: Sofhia\ndue: none\nowed: wearer', 'message', 's_sofia', names), order)
        .toMatchObject({ person: { chat: 's_sofia' } });
      expect(await kept('Sophia sends you the photos tomorrow.\nwho: Sofhia\ndue: none\nowed: wearer', 'message', 's_sophia', names), order)
        .toMatchObject({ person: { chat: 's_sophia' } });
    }
  });

  it('keeps a promise heard in the talk on the chat of the namesake it names, whichever comes first in the names', async () => {
    for (const names of ORDERS) {
      const order = names.join(', ');
      expect(await kept('Send Sofia the slides tomorrow.\nwho: Sofia\ndue: none\nowed: them', 'talk', null, names), order)
        .toMatchObject({ name: 'Sofia', person: { chat: 's_sofia' } });
      expect(await kept('Text Sophia the address in an hour.\nwho: Sophia\ndue: none\nowed: them', 'talk', null, names), order)
        .toMatchObject({ name: 'Sophia', person: { chat: 's_sophia' } });
      expect(await kept('Bring Sophia the folder on Thursday.\nwho: Sophia Lind\ndue: none\nowed: them', 'talk', null, names), order)
        .toMatchObject({ person: { chat: 's_sophia' } });
      expect(await kept('Aunt Sofia sends you the recipe tomorrow.\nwho: Aunt Sofia\ndue: none\nowed: wearer', 'talk', null, names), order)
        .toMatchObject({ person: { chat: 's_sofia' } });
      expect(await kept('Aunt Sophia sends you the recipe tomorrow.\nwho: Aunt Sophia\ndue: none\nowed: wearer', 'talk', null, names), order)
        .toMatchObject({ person: { chat: 's_sophia' } });
    }
  });

  it('still finds a name written as it sounds when no known name is written so, and keeps one the inbox does not have with no person', async () => {
    expect(await kept('Send Sofi the slides tomorrow.\nwho: Sofi\ndue: none\nowed: them', 'talk', null)).toMatchObject({ person: { chat: 's_sofia' } });
    expect(await kept('Text Sophie the address.\nwho: Sophie\ndue: none\nowed: them', 'talk', null)).toMatchObject({ person: { chat: 's_sophia' } });
    expect(await kept('Pay Leo back on Friday.\nwho: leo\ndue: none\nowed: them', 'talk', null)).toMatchObject({ person: { chat: 's_leo' } });
    expect(await kept('Alex pays you back tomorrow.\nwho: Alex\ndue: none\nowed: wearer', 'talk', null)).toMatchObject({ name: 'Alex', person: null });
  });

  it('never takes a known name for a word of under three letters it shares with the name written', async () => {
    const mia: InboxPerson = { name: 'Mia Li', network: 'telegram', chat: 'c_mia', lastAt: null, unread: 0 };
    const inbox = { people: async (q: string) => (mia.name.toLowerCase().startsWith(q.toLowerCase()) ? [mia] : []) } as unknown as Inbox;
    expect(await personFor(inbox, [mia.name], 'Jo Li')).toBeNull();
    expect(await personFor(inbox, [mia.name], 'Mia')).toBe(mia);
    expect(await personFor(inbox, [mia.name], 'Mia Li')).toBe(mia);
  });
});

// ---- what the writers are told ----

describe('what the writers of a summary and of the inbox are told', () => {
  const SUMMARY: WriteJob = {
    kind: 'summary', question: "What's new with Anna?", who: 'Anna Virtanen', network: 'telegram', now: '2026-11-24T16:00:00Z',
    messages: [
      { from: 'Anna Virtanen', text: 'Long day at work', at: '2026-11-24T13:00:00Z', mine: false },
      { from: 'Me', text: 'Hang in there', at: '2026-11-24T13:10:00Z', mine: true },
      { from: 'Anna Virtanen', text: 'Are we still on for 6 tonight?', at: '2026-11-24T15:35:00Z', mine: false },
    ],
  };
  const chat = (name: string, lastAt: string, text: string) => ({ name, network: 'telegram', lastAt, unread: 1, messages: [{ from: name, text, at: lastAt, mine: false }] });
  const INBOX: WriteJob = {
    kind: 'inbox', question: 'What did I miss?', now: '2026-11-24T16:00:00Z',
    chats: [chat('Mia Korhonen', '2026-11-24T15:48:00Z', 'Are you on your way?'), chat('Anna Virtanen', '2026-11-24T15:35:00Z', 'Are we still on for 6 tonight?')],
  };

  it('numbers the messages of a summary from 1, oldest first, the wearer\'s too', () => {
    const u = userFor(SUMMARY, 'UTC');
    expect(u).toContain('The latest messages from the chat with «Anna Virtanen» on telegram, oldest first, numbered:');
    expect(u).toContain('1. «Anna Virtanen», Tue, 24 Nov 2026, 13:00: «Long day at work»');
    expect(u).toContain('2. The wearer, Tue, 24 Nov 2026, 13:10: «Hang in there»');
    expect(u).toContain('3. «Anna Virtanen», Tue, 24 Nov 2026, 15:35: «Are we still on for 6 tonight?»');
  });

  it('numbers the chats of the inbox from 1, the most recent first', () => {
    const u = userFor(INBOX, 'UTC');
    expect(u).toContain('Their most recent chats, the most recent first, numbered:');
    expect(u).toContain('1. «Mia Korhonen» on telegram, last message Tue, 24 Nov 2026, 15:48, 1 unread.');
    expect(u).toContain('2. «Anna Virtanen» on telegram, last message Tue, 24 Nov 2026, 15:35, 1 unread.');
    expect(u.indexOf('1. «Mia')).toBeLessThan(u.indexOf('2. «Anna'));
  });

  it('asks a summary for its from: line before the answer, and the inbox for its own after it, each by number', () => {
    const summary = systemFor('summary');
    expect(summary).toContain('Start with one line that names, by its number, the message the first thing you say is taken from, as in: from: 4. Only when you reply Not found., write: from: none.');
    expect(summary).toContain('That line is never shown. Then write the answer on the next line.');
    expect(summary).toContain('Reply with the from line and the answer only.');
    expect(summary).not.toContain('Reply with the answer only.');
    const inbox = systemFor('inbox');
    expect(inbox).toContain('After the answer, write one more line that names, by its number, the chat of the person the answer names first, as in: from: 2, or from: none when it names nobody. That line is never shown.');
    expect(inbox).toContain('The chats come numbered, with the most recent first.');
    expect(inbox).toContain('Reply with the answer and then the from line, only.');
    expect(inbox).not.toContain('Reply with the answer only.');
  });

  it('reads an inbox answer whose from: line comes after it, as its writer is asked to write it', async () => {
    const client = claudeStreams([{ steps: [{ text: 'Mia asks if you are on your way. ' }, { text: 'Anna asks about six tonight.' }, { text: '\nfrom: 1' }] }]);
    const seen: string[] = [];
    const heads: [HeadKey, string][] = [];
    const result = await createWriter({ client, zone: 'UTC', hedgeMs: 0 }).write(INBOX, (w) => seen.push(w), undefined, { head: (k, v) => { heads.push([k, v]); } });
    expect(result).toEqual({ ok: true, text: 'Mia asks if you are on your way. Anna asks about six tonight.' });
    expect(heads).toEqual([['from', '1']]);
    expect(seen).toEqual(['Mia asks if you are on your way. Anna asks about six tonight.']);
  });
});

// ---- the from: line on its way to the lens ----

describe('the from: line of a summary and of the inbox never reaches the lens', () => {
  /** A text streamed word by word, each word with the space after it. */
  const pieces = (text: string): ClaudeScript => ({ steps: text.split(/(?<= )/u).map((t) => ({ text: t })) });

  async function write(job: WriteJob, scripts: ClaudeScript[]) {
    const seen: string[] = [];
    const heads: [HeadKey, string][] = [];
    const result = await createWriter({ client: claudeStreams(scripts), zone: 'UTC', hedgeMs: 0 }).write(job, (w) => seen.push(w), undefined, {
      head: (k, v) => { heads.push([k, v]); },
    });
    return { result, seen, heads };
  }

  const SUMMARY: WriteJob = { kind: 'summary', question: 'Catch me up on Jonas.', who: 'Jonas Berg', network: 'telegram', now: '2026-11-25T15:00:00Z', messages: [{ from: 'Jonas Berg', text: 'Is Leo still doing game night on Sunday? What time?', at: '2026-11-25T14:54:00Z', mine: false }] };
  const INBOX: WriteJob = { kind: 'inbox', question: 'What did I miss?', now: '2026-11-25T15:00:00Z', chats: [{ name: 'Jonas Berg', network: 'telegram', lastAt: '2026-11-25T14:54:00Z', unread: 1, messages: SUMMARY.messages }] };

  it('hands the from: line over as a head and shows only the answer after it, clause by clause', async () => {
    for (const job of [SUMMARY, INBOX]) {
      const r = await write(job, [pieces('from: 1\nJonas asks about Sunday; he wants the time.')]);
      expect(r.result, job.kind).toEqual({ ok: true, text: 'Jonas asks about Sunday; he wants the time.' });
      expect(r.heads).toEqual([['from', '1']]);
      expect(r.seen).toEqual(['Jonas asks about Sunday;', 'Jonas asks about Sunday; he wants the time.']);
    }
  });

  it('shows nothing written before the from: line', async () => {
    const r = await write(SUMMARY, [pieces('Let me look at his newest message.\nfrom: 1\nJonas asks about Sunday.')]);
    expect(r.result).toEqual({ ok: true, text: 'Jonas asks about Sunday.' });
    expect(r.seen.join(' ')).not.toMatch(/look|from/i);
  });

  it('reads "from: none" and Not found. as not found, and shows nothing', async () => {
    const r = await write(SUMMARY, [pieces('from: none\nNot found.')]);
    expect(r.result).toEqual({ ok: false, why: 'notfound' });
    expect(r.seen).toEqual([]);
  });

  it('still gives an answer written with no from: line, whole, once it has ended', async () => {
    const r = await write(INBOX, [pieces('Jonas asks about Sunday.')]);
    expect(r.result).toEqual({ ok: true, text: 'Jonas asks about Sunday.' });
    expect(r.heads).toEqual([]);
    expect(r.seen).toEqual(['Jonas asks about Sunday.']);
  });

  it('reads a from: line written after the answer, and never shows it', async () => {
    const r = await write(SUMMARY, [wrote('Jonas asks about Sunday.\nfrom: 1')]);
    expect(r.result).toEqual({ ok: true, text: 'Jonas asks about Sunday.' });
    expect(r.heads).toEqual([['from', '1']]);
    expect(r.seen.filter((w) => /from/i.test(w))).toEqual([]);
  });
});
