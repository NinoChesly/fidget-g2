// Who is waiting, asked by a tap on a dark lens or by his name alone: the answer says what at most two people want, each said
// whole, only names the others, and may take two rows of the home card.
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import { Turn, WAITING, type TurnDeps } from '../src/engine/turn';
import { SAMPLE_CHATS } from '../src/inbox/sample-data';
import { createWriter } from '../src/writer/claude';
import { WAITING_WORDS, systemFor, userFor, type WriteJob } from '../src/writer/prompts';
import { claudeStreams, wrote, type ClaudeScript } from './fake-stream';
import { NAMES, NOW, ZONE, fakeAnthropic, fakeClock, jevFetch, recorder, recordingInbox, scriptedJev, scriptedWriter, type JevScript } from './fakes';

const KINDS = ['ask', 'tell', 'reply', 'summary', 'inbox', 'gist', 'chat', 'whisper', 'pledge', 'promises', 'nudge', 'confirm'] as const;
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

const chat = (name: string, lastAt: string, text: string) => ({ name, network: 'telegram', lastAt, unread: 1, messages: [{ from: name, text, at: lastAt, mine: false }] });
const ASKED: Extract<WriteJob, { kind: 'inbox' }> = {
  kind: 'inbox', question: 'What did I miss?', now: '2026-11-24T16:00:00Z',
  chats: [
    chat('Mia Korhonen', '2026-11-24T15:48:00Z', 'Are you on your way?'), chat('Anna Virtanen', '2026-11-24T15:35:00Z', 'Are we still on for 6 tonight?'),
    chat('Jonas Berg', '2026-11-24T15:10:00Z', 'Is Leo still doing game night on Sunday? What time?'), chat('Leo Salminen', '2026-11-23T07:00:00Z', 'What are you bringing on Sunday?'),
  ],
};
const TAPPED: Extract<WriteJob, { kind: 'inbox' }> = { ...ASKED, question: WAITING.question, waiting: true };

// 22 words, as the writer answers the sample inbox's four; and one that runs on to 26.
const WHOLE = "Mia asks if you're on your way, and Anna asks if you're still on for 6 tonight. Jonas and Leo wrote too.";
const LONG = "Mia asks if you're on your way, and Anna asks if you're still on for 6 tonight. Jonas, Leo and Sofia are waiting for you too.";

describe('who is waiting: what its writer is told', () => {
  const waiting = systemFor('inbox', true);
  const asked = systemFor('inbox');

  it('says what at most two people want, each in a whole clause, and only names anyone else who waits', () => {
    expect(waiting).toContain('The wearer woke the lens to see who is waiting on them, and this answer is the first thing they read. Lead with the one that matters most.');
    expect(waiting).toContain('Say what at most two people want: the two whose messages most need the wearer now, each in a whole clause, as a friend would put it. Anyone else who is waiting for an answer is only named, in a short sentence of their own.');
    expect(waiting).toContain('As in: Kim asks if the rehearsal has moved to Thursday, and Ben wants the guest list. Ola and Pia wrote too.');
  });

  it('may take 22 words, two rows of the lens, where any other answer about the inbox has 16', () => {
    expect(WAITING_WORDS).toBe(22);
    expect(waiting).toContain('At most 22 words in all: the answer has two rows of the lens.');
    expect(waiting).not.toContain('16 words');
    expect(asked).toContain('Lead with the one that matters most, in at most 16 words in all.');
    for (const part of ['22 words', 'woke the lens', 'at most two people', 'only named']) expect(asked).not.toContain(part);
  });

  it('keeps every other rule of an answer about the inbox, in its place', () => {
    const rest = (system: string, lead: number) => { const lines = system.split('\n'); return [lines[0], ...lines.slice(1 + lead)]; };
    expect(rest(waiting, 4)).toEqual(rest(asked, 1));
    expect(waiting.split('\n').at(-1)).toBe('Reply with the answer and then the from line, only.');
  });

  it('is told for the inbox only', () => {
    for (const kind of KINDS) if (kind !== 'inbox') expect(systemFor(kind, true), kind).toBe(systemFor(kind));
  });

  it('gives an example within its own bounds, about nobody of the sample inbox, with no em dash and no maker named', () => {
    const example = /As in: (.+)$/m.exec(waiting)?.[1] ?? '';
    expect(words(example)).toBeLessThanOrEqual(WAITING_WORDS);
    for (const c of SAMPLE_CHATS) expect(waiting, c.name).not.toContain(c.name.split(' ')[0]);
    expect(waiting).not.toMatch(/\u2014|Claude|Anthropic|\bAI\b/);
  });

  it('gets the question, the time and the chats as any answer about the inbox does', () => {
    const u = userFor(TAPPED, 'UTC');
    expect(u).toContain('The wearer asks: «Who is waiting on me, and what do they want?»');
    expect(u).toBe(userFor({ ...TAPPED, waiting: undefined }, 'UTC'));
  });
});

describe('who is waiting: the writer', () => {
  const write = async (job: WriteJob, script: ClaudeScript) => {
    const client = claudeStreams([script]);
    const seen: string[] = [];
    const result = await createWriter({ client, zone: 'UTC', hedgeMs: 0 }).write(job, (w) => seen.push(w));
    return { result, seen, system: client.calls[0].system };
  };

  it('sends its rules for the lens\'s own question, and the rules of any answer about the inbox otherwise', async () => {
    expect((await write(TAPPED, wrote(`${WHOLE}\nfrom: 1`))).system).toBe(systemFor('inbox', true));
    expect((await write(ASKED, wrote('Mia asks if you are on your way.\nfrom: 1'))).system).toBe(systemFor('inbox'));
  });

  it('shows an answer of 22 words whole, where any other answer about the inbox is cut at 16', async () => {
    expect(words(WHOLE)).toBe(22);
    expect(await write(TAPPED, wrote(`${WHOLE}\nfrom: 1`))).toMatchObject({ result: { ok: true, text: WHOLE }, seen: [WHOLE] });
    const three = 'Mia asks if you are on your way. Anna asks if six tonight still works. Jonas and Leo wrote too.';
    expect(words(three)).toBe(20);
    expect(await write(TAPPED, wrote(`${three}\nfrom: 1`))).toMatchObject({ result: { ok: true, text: three } });
    expect(await write(ASKED, wrote(`${three}\nfrom: 1`))).toMatchObject({ result: { ok: true, text: 'Mia asks if you are on your way. Anna asks if six tonight still works.' } });
  });

  it('cuts one that runs past 22 words after the last clause that ends within them', async () => {
    expect(words(LONG)).toBe(26);
    const kept = "Mia asks if you're on your way, and Anna asks if you're still on for 6 tonight.";
    expect(await write(TAPPED, wrote(`${LONG}\nfrom: 1`))).toMatchObject({ result: { ok: true, text: kept }, seen: [kept] });
  });

  it('types only whole clauses within the 22 words when its from line comes first', async () => {
    const pieces: ClaudeScript = { steps: `from: 1\n${LONG}`.split(/(?<= )/u).map((text) => ({ text })) };
    const kept = "Mia asks if you're on your way, and Anna asks if you're still on for 6 tonight.";
    expect((await write(TAPPED, pieces)).seen).toEqual([kept]);
  });
});

describe('who is waiting: the turn', () => {
  const rig = (judge?: JevScript['judge']) => {
    const { events, emit } = recorder();
    const writer = scriptedWriter({ words: [WHOLE], steps: [{ head: ['from', '1'] }] });
    const jev = scriptedJev(judge ? { judge } : {});
    const deps: TurnDeps = { inbox: recordingInbox(() => NOW), jev, writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => 'd1' };
    return { deps, events, writer, jev };
  };

  it('marks the job as the lens\'s own question on a tap and on his name alone', async () => {
    const tapped = rig();
    expect(await new Turn(tapped.deps, { held: false, lens: null }).now()).toMatchObject({ kind: 'answer', person: { chat: 's_mia' } });
    expect(tapped.writer.jobs).toMatchObject([{ kind: 'inbox', question: WAITING.question, waiting: true }]);
    expect(tapped.jev.calls).toHaveLength(0);
    const named = rig();
    await new Turn(named.deps, { held: false, lens: null }).final('Fidget.');
    expect(named.writer.jobs).toMatchObject([{ kind: 'inbox', question: WAITING.question, waiting: true }]);
    expect(named.events.at(-1)).toMatchObject({ t: 'answer', text: WHOLE });
  });

  it('leaves the same question asked in words an answer about the inbox like any other', async () => {
    const asked = rig({ for_fidget: 0.95, verb: 'ask', person: 'none', about: 'inbox' });
    await new Turn(asked.deps, { held: true, lens: null }).final('Who is waiting on me?');
    expect(asked.writer.jobs).toHaveLength(1);
    expect(asked.writer.jobs[0]).toMatchObject({ kind: 'inbox', question: 'Who is waiting on me?' });
    expect(asked.writer.jobs[0]).not.toHaveProperty('waiting');
  });
});

describe('a tap on a dark lens, in a session', () => {
  it('has the writer answer by the rules for who is waiting, and the answer reaches the lens whole', async () => {
    const clock = fakeClock(NOW);
    const { events, emit } = recorder();
    const anthropic = fakeAnthropic([{ words: [`${WHOLE}\nfrom: 1`] }]);
    const fetch = jevFetch({});
    const deps: SessionDeps = {
      anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear, newId: () => 'd1',
      sampleOff: false, callBudget: 100, hedgeMs: 60_000, earlyCatch: false, jevAllowed: async () => true,
      makeInbox: () => recordingInbox(clock.now, {}, { arrived: true }),
      connect: async () => { throw new Error('no speech in this test'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
    };
    const session = new Session(deps);
    await session.onText(JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: ZONE, picked: [], arrived: true }));
    await session.onText(JSON.stringify({ t: 'now' }));
    const answers = events.filter((e): e is Extract<ServerEvent, { t: 'answer' }> => e.t === 'answer');
    expect(answers).toMatchObject([{ text: WHOLE, person: { chat: 's_mia' } }]);
    expect(anthropic.calls).toHaveLength(1);
    expect(anthropic.calls[0].system).toBe(systemFor('inbox', true));
    expect(fetch.jevCalls).toHaveLength(0);
  });
});
