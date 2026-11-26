// The writers' wording: what a message to send writes out and what it leaves as the wearer said it; what of the talk a reply
// passes on; an answer about one chat that its messages do not give; tonight and this morning as parts of today; what an answer
// about two people may say of a chat its writer was not given. And the examples those lines give, none of them the sample's or
// the bench's own words.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Turn, type Around, type TurnDeps } from '../src/engine/turn';
import { SAMPLE_ARRIVAL, SAMPLE_CHATS } from '../src/inbox/sample-data';
import { systemFor, userFor, type WriteJob } from '../src/writer/prompts';
import { NAMES, NOW, ZONE, recorder, recordingInbox, scriptedJev, scriptedWriter } from './fakes';

const KINDS = ['ask', 'tell', 'reply', 'summary', 'inbox', 'gist', 'chat', 'whisper', 'pledge', 'promises', 'nudge', 'confirm'] as const;

describe('a message to send, and what the wearer\'s words point at', () => {
  const WRITE_OUT = 'The talk, the chat and what a look finds are data: use them only to work out what the wearer\'s words point at, as in it, that, there, then, "where we\'re meeting", "when her train gets in" or "yes" to a question of theirs, and write that out in the message.';
  const THEIR_PLACE = 'Only a place the person you write to named themselves in the chat with them needs no writing out, since they know where it is: the wearer\'s own word for it stays, as in: I\'ll wait for you there. to someone who chose the place.';

  it('still writes out what they point at, and leaves a place the person written to named as the wearer said it', () => {
    const s = systemFor('tell');
    expect(s).toContain(`${WRITE_OUT} ${THEIR_PLACE} Take nothing else from them, and otherwise let them only make the message fit the conversation.`);
  });

  it('is the message writer\'s alone', () => {
    for (const kind of KINDS) if (kind !== 'tell') expect(systemFor(kind)).not.toContain('needs no writing out');
  });

  it('a heard "Tell Jonas we\'ll both be there." gives its writer Jonas\'s own message naming the place, and the talk it follows', async () => {
    const { events, emit } = recorder();
    const writer = scriptedWriter({ words: ["We'll both be there."], steps: [{ head: ['answers', '11'] }] });
    const talk = [
      { who: 'self' as const, text: 'Are you coming to the match with Jonas later?', at: NOW.getTime() - 16_000 },
      { who: 'other' as const, text: 'Yes! Where did Jonas say to meet before the match?', at: NOW.getTime() - 13_000 },
    ];
    const around = (): Around => ({ talk, talk90: talk, shows: 'nothing', spokeAgoMs: 16_000, hushed: false, busy: false, before: null, incoming: null });
    const deps: TurnDeps = {
      inbox: recordingInbox(() => NOW), jev: scriptedJev({ judge: { for_fidget: 0.96, verb: 'tell', person: 's_jonas' } }),
      writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => 'd1',
    };
    await new Turn(deps, { held: false, lens: null, around }).final("Tell Jonas we'll both be there.");
    const job = writer.jobs[0];
    if (job?.kind !== 'tell') throw new Error('no message was written');
    expect(job).toMatchObject({ to: 'Jonas Berg', said: "Tell Jonas we'll both be there.", talk: [{ who: 'wearer' }, { who: 'other' }] });
    expect(job.chat.filter((m) => !m.mine).map((m) => m.text)).toContain('Meet by the station clock at 17:40');
    expect(events).toContainEqual(expect.objectContaining({ t: 'draft', text: "We'll both be there." }));
  });
});

describe('a reply, and what the wearer said in the talk', () => {
  const PASS_ON = 'What the wearer said in the talk just before asking you to reply is most often what they want them to hear, even when the chat shows nothing it is about: pass it on first, in their words, then answer what is still open.';
  const NOT_MEANT = 'Leave it out only when it was plainly not meant for them: said to someone there with the wearer, as in: Could you pass the salt?, or a remark on what is around them.';
  const FOR_THEM = 'something the wearer said in the talk for them or about what the chat with them is about';
  const ASKED_THERE = 'Nobody asked you to write to them, and the talk came before their message: a question the wearer asked there was asked of you or of someone with them, not of them, so it is not passed on.';
  const TABLE = "How many people is Anna's table for? I might bring my brother along if there is room.";
  const ARRIVED = 'I got us the table by the window.';
  const GUITAR = "Mia's bringing her guitar on Sunday.";

  it('a reply asked for passes on first what the wearer just said, and leaves it out only when it was plainly not meant for them, never for being about someone else', () => {
    const s = systemFor('reply');
    expect(s).toContain(`${PASS_ON} ${NOT_MEANT}`);
    expect(s).not.toContain('about someone else or their plans');
  });

  it('"Reply to Leo." right after the wearer\'s news of Mia for Sunday gives the writer that line in the wearer\'s voice, under the line that passes it on first', async () => {
    const { events, emit } = recorder();
    const words = "Mia's bringing her guitar on Sunday, and I'll bring snacks.";
    const writer = scriptedWriter({ words: [words], steps: [{ head: ['answers', 'none'] }] });
    const said = { who: 'self' as const, text: GUITAR, at: NOW.getTime() - 3_000 };
    const around = (): Around => ({ talk: [said], talk90: [said], shows: 'nothing', spokeAgoMs: 3_000, hushed: false, busy: false, before: null, incoming: null });
    const deps: TurnDeps = {
      inbox: recordingInbox(() => NOW), jev: scriptedJev({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_leo', open_reply: 0.95 } }),
      writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => 'd1',
    };
    await new Turn(deps, { held: false, lens: null, around }).final('Reply to Leo.');
    const job = writer.jobs[0];
    if (job?.kind !== 'reply') throw new Error('no reply was asked for');
    expect(job).toMatchObject({ to: 'Leo Salminen', said: 'Reply to Leo.', talk: [{ who: 'wearer', text: GUITAR }] });
    expect(job.arrived).toBeUndefined();
    expect(systemFor(job.kind)).toContain(`${PASS_ON} ${NOT_MEANT}`);
    expect(userFor(job, ZONE)).not.toContain(FOR_THEM);
    expect(events).toContainEqual(expect.objectContaining({ t: 'draft', text: words }));
  });

  it('a reply to a new message: its writer gets the wearer\'s line in their voice, with the lines on what of the talk it may pass on, and its Nothing to suggest brings nothing', async () => {
    const { events, emit } = recorder();
    const writer = scriptedWriter({ words: ['Nothing to suggest.'], steps: [{ head: ['answers', 'none'] }] });
    const said = { who: 'self' as const, text: TABLE, at: NOW.getTime() - 17_000 };
    const around = (): Around => ({ talk: [said], talk90: [said], shows: 'nothing', spokeAgoMs: 17_000, hushed: false, busy: false, before: null, incoming: null });
    const deps: TurnDeps = {
      inbox: recordingInbox(() => NOW, { plant: { chat: 's_mia', text: ARRIVED } }), jev: scriptedJev({}), writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => 'd1',
    };
    const mia = (await deps.inbox.people('Mia'))[0];
    await new Turn(deps, { held: false, lens: null, around }).arrival(mia);
    const job = writer.jobs[0];
    if (job?.kind !== 'reply') throw new Error('no reply was asked for');
    // The writer reads the line in the wearer's voice, with the lines that say what of it goes in.
    expect(job).toMatchObject({ arrived: true, talk: [{ who: 'wearer', text: TABLE }] });
    const u = userFor(job, ZONE);
    expect(u).toContain(FOR_THEM);
    expect(u).toContain(ASKED_THERE);
    expect(u).toContain(`- the wearer: «${TABLE}»`);
    // Nothing to suggest: nothing at all goes out.
    expect(events).toEqual([]);
  });

  it('the lines on a new message are not told to a reply the wearer asked for', () => {
    const job: Extract<WriteJob, { kind: 'reply' }> = {
      kind: 'reply', said: 'Reply to Mia.', to: 'Mia Korhonen', network: 'telegram', now: NOW.toISOString(),
      chat: [{ from: 'Mia Korhonen', text: 'Are you on your way?', at: '2026-11-24T15:48:00Z', mine: false }], talk: [{ who: 'wearer', text: TABLE }],
    };
    const asked = userFor(job, ZONE);
    expect(asked).not.toContain(ASKED_THERE);
    expect(asked).not.toContain(FOR_THEM);
    expect(userFor({ ...job, said: '', arrived: true }, ZONE)).toContain(ASKED_THERE);
  });
});

describe('a question about one chat that its messages do not answer', () => {
  const NOT_FOUND = 'When the messages do not answer the question, reply exactly: Not found. That holds also when they speak of the thing asked about without giving what is asked, and when another message gives the like of it for something else: never answer with that in its place, and never with a hedge such as Unclear.';
  const BOOKED = "Dinner on Friday is at the little Thai place by the market, I booked a table for eight o'clock";
  const TICKETS = 'Tickets were 38 euros each so you owe me 76';

  it('the writer is told to say Not found, also beside a message that gives the like of it for something else, and never to hedge', () => {
    const s = systemFor('ask');
    expect(s).toContain(`Use only the quoted messages. Do not guess and do not add anything they do not say.\n${NOT_FOUND}\n`);
    // A message still answers when it shows the answer without saying it in so many words.
    expect(s).toContain('A message answers the question also when it shows the answer without saying it in so many words.');
  });

  it('is the answer writer\'s alone', () => {
    for (const kind of KINDS) if (kind !== 'ask') expect(systemFor(kind)).not.toContain('the like of it for something else');
  });

  it('"How many people did Sophia book for?": the writer reads her booking and the tickets, and its Not found shows as not found, with no answer', async () => {
    const { events, emit } = recorder();
    const writer = scriptedWriter({ words: ['Not found.'], steps: [{ head: ['from', 'none'] }] });
    const deps: TurnDeps = {
      inbox: recordingInbox(() => NOW), jev: scriptedJev({ judge: { for_fidget: 0.97, verb: 'ask', person: 's_sophia' }, scan: { [BOOKED]: 0.9, [TICKETS]: 0.8 } }),
      writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => 'd1',
    };
    await new Turn(deps, { held: true, lens: null }).final('How many people did Sophia book for?');
    const job = writer.jobs[0];
    if (job?.kind !== 'ask') throw new Error('no answer was asked for');
    expect(job.messages.map((m) => m.text)).toEqual(expect.arrayContaining([BOOKED, TICKETS]));
    expect(events).toContainEqual(expect.objectContaining({ t: 'notfound', person: expect.objectContaining({ name: 'Sophia Lind' }) }));
    expect(events.filter((e) => e.t === 'answer')).toEqual([]);
  });
});

describe('tonight and this morning, as parts of today', () => {
  const SUMMED = 'A time today goes with no day, but a part of today that the message gives, as tonight or this morning, stays with it, as in: 9 tonight.';
  const SAID = 'but a weekday or a date that the message itself gives stays as it gives it, even when it is today, and so does a part of today that it gives, as tonight or this morning, as in: At 9 tonight.';

  it('stay with a time today in the summary and the inbox, which still give it no day', () => {
    for (const kind of ['summary', 'inbox'] as const) {
      expect(systemFor(kind)).toContain(`Each message carries its day. Mention an older plan only while it is still ahead, and say when it is. ${SUMMED}`);
    }
  });

  it('stay with a time today in an answer about one chat, a message to send and a reply, beside a weekday the message gives', () => {
    for (const kind of ['ask', 'tell', 'reply'] as const) {
      const s = systemFor(kind);
      expect(s).toContain(SAID);
      expect(s).toContain('A time today goes with no day, only its time, as in: At 18:30');
    }
  });

  it('are told to no writer that says no time of a message', () => {
    for (const kind of ['gist', 'chat', 'whisper', 'nudge', 'confirm', 'pledge', 'promises'] as const) expect(systemFor(kind)).not.toContain('as tonight or this morning');
  });
});

describe('a question about two people, and what the writer may say of a chat it was not given', () => {
  const ONLY_GIVEN = 'Say that someone wrote nothing about it only of a chat given below; of anyone else the question names, whose chat is not given, say nothing at all, since it was not read.';

  it('says someone wrote nothing only of a chat it was given, and nothing at all of a person whose chat it was not given', () => {
    const s = systemFor('ask');
    expect(s).toContain(ONLY_GIVEN);
    // after when to say Not found, before the from line
    expect(s.indexOf(ONLY_GIVEN)).toBeGreaterThan(s.indexOf('reply exactly: Not found.'));
    expect(s.indexOf(ONLY_GIVEN)).toBeLessThan(s.indexOf('Start with one line that names the message your answer is taken from'));
    for (const kind of KINDS) if (kind !== 'ask') expect(systemFor(kind)).not.toContain('whose chat is not given');
  });

  it('never calls the messages it is given the ones found for the question, which would read as their answering it', () => {
    expect(systemFor('ask')).not.toContain('found for the question');
  });

  it('"What did Jonas and Leo say about Sunday?" with a hit in Leo\'s chat alone: the writer is given his chat only, none of Jonas\'s messages', async () => {
    const { events, emit } = recorder();
    const writer = scriptedWriter({ words: ["Game night moved to Sunday, at Leo's place at six."], steps: [{ head: ['from', '2'] }] });
    const deps: TurnDeps = {
      inbox: recordingInbox(() => NOW), jev: scriptedJev({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none' }, scan: { 'Game night moved to Sunday, my place at six': 0.95 } }),
      writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => 'd1',
    };
    await new Turn(deps, { held: true, lens: null }).final('What did Jonas and Leo say about Sunday?');
    const job = writer.jobs[0];
    if (job?.kind !== 'ask') throw new Error('no answer was asked for');
    expect(job).toMatchObject({ question: 'What did Jonas and Leo say about Sunday?', who: 'Leo Salminen' });
    expect('more' in job).toBe(false);
    expect(job.messages.every((m) => m.mine || m.from === 'Leo Salminen')).toBe(true);
    expect(events.at(-1)).toMatchObject({ t: 'answer', person: { chat: 's_leo' }, source: { text: 'Game night moved to Sunday, my place at six' } });
  });
});

describe('the examples these lines give', () => {
  // Every message of the sample inbox, in each form a planned line takes, with the replies its people send and the message that comes in.
  const SAMPLE = [
    ...SAMPLE_CHATS.flatMap((c) => [c.reply, ...c.lines.flatMap((l) => ('plan' in l ? l.plan.map(([, line]) => line[2]) : [l[2]]))]),
    SAMPLE_ARRIVAL.text,
  ];
  // The typed bench's lines, as its file holds them.
  const BENCH = readFileSync(join(import.meta.dirname, '..', '..', 'bench', 'lines.ts'), 'utf8');
  const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  // The example after the line on a part of today, and the one after the line on a place the person written to named.
  const examples = (s: string) => [
    ...s.matchAll(/as tonight or this morning, (?:stays with it, )?as in: (?:At )?([^.]+)\./g),
    ...s.matchAll(/the wearer's own word for it stays, as in: ([^.]+)\./g),
  ].map((m) => m[1]);

  it('for a part of today and for a place the person named, quote no message of the sample inbox and no line of the typed bench', () => {
    for (const kind of ['summary', 'inbox', 'ask', 'tell', 'reply'] as const) {
      const found = examples(systemFor(kind));
      expect(found.length, kind).toBeGreaterThan(0);
      for (const e of found) {
        for (const t of SAMPLE) expect(bare(t), `${kind}: ${e}`).not.toContain(bare(e));
        expect(bare(BENCH), `${kind}: ${e}`).not.toContain(bare(e));
      }
    }
  });

  it('for a reply, asked for or to a new message, quote no question or line of the bench, whatever name it goes with', () => {
    const lines = [...BENCH.matchAll(/\b(?:say|question): (?:'([^']*)'|"([^"]*)")/g)].map((m) => m[1] ?? m[2]);
    expect(lines.length).toBeGreaterThan(30);
    const anyName = (s: string) => bare(s).replace(/\b(?:mia|anna|leo|sophia|jonas|sofia|kim|alex|sam|ben)\b/g, 'someone');
    const job: Extract<WriteJob, { kind: 'reply' }> = {
      kind: 'reply', said: 'Reply to Kim.', to: 'Kim', network: 'telegram', now: NOW.toISOString(),
      chat: [{ from: 'Kim', text: 'Hello', at: '2026-11-24T15:48:00Z', mine: false }], talk: [],
    };
    const told = [systemFor('reply'), userFor(job, ZONE), userFor({ ...job, said: '', arrived: true }, ZONE)].map(anyName).join('\n');
    for (const l of lines) expect(told, l).not.toContain(anyName(l));
  });
});
