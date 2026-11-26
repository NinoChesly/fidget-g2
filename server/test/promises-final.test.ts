// Promises, the final rounds: one said again shows nothing, whatever comes first of its words and the judge's reading.

import { describe, expect, it } from 'vitest';
import type { Pledge, ServerEvent } from '@fidget/shared';
import { pledgeInMessage, type KeepDeps } from '../src/engine/keep';
import { Session, type SessionDeps } from '../src/engine/session';
import { Turn, bubble, type Around, type TurnDeps, type TurnStart } from '../src/engine/turn';
import type { Inbox } from '../src/inbox/types';
import type { Jev } from '../src/jev/client';
import { judgeQuestions } from '../src/jev/questions';
import type { Writer, WriteResult } from '../src/writer/claude';
import { systemFor, userFor, when, type WriteJob } from '../src/writer/prompts';
import { NAMES, NOW, ZONE, fakeAnthropic, fakeClock, flush, jevAnswers, jevFetch, recorder, recordingInbox, scriptedWriter, type JevScript } from './fakes';

const kinds = (events: ServerEvent[]) => events.map((e) => e.t);
// NOW is Tuesday 24 November 2026, 18:00 in Helsinki.
const THREE = (first: string, who: string, due: string, owed: 'wearer' | 'them' = 'them') => `${first}\nwho: ${who}\ndue: ${due}\nowed: ${owed}`;
const LEO = { name: 'Leo Salminen', network: 'discord', chat: 's_leo', others: 0 };
const DECK: Pledge = { id: 'p0', text: 'Send Leo the deck by Friday.', mine: true, name: 'Leo', person: LEO, due: null, at: '2026-11-24T17:00:00+02:00', from: 'talk' };
const OVERHEARD = { for_fidget: 0.1, verb: 'none' as const, person: 'none', pledge: 0.9 };
const SAID = 'Right, the deck goes to Leo before Friday then.';

/** A judge whose answers come from a script; its reading of whether a promise is an open one again waits for let(), or fails. */
function judge(script: JevScript, again: 'now' | 'held' | 'fails' = 'now'): Jev & { let(): void; againAsked(): number } {
  let go: () => void = () => {};
  const gate = new Promise<void>((resolve) => { go = resolve; });
  let asked = 0;
  return {
    let: () => go(),
    againAsked: () => asked,
    async ask(state, questions) {
      if (Object.keys(questions).some((k) => k.startsWith('again_'))) {
        asked += 1;
        if (again === 'fails') throw new Error('the judge is down');
        if (again === 'held') await gate;
      }
      return { answers: jevAnswers(script, questions, state), tokens: 100 };
    },
  };
}

/** A writer whose first words come at once and whose last words and answer wait for finish(). */
function stepped(first: string, result: WriteResult): Writer & { finish(): void; jobs: WriteJob[] } {
  let go: () => void = () => {};
  const done = new Promise<void>((resolve) => { go = resolve; });
  const jobs: WriteJob[] = [];
  return {
    jobs,
    finish: () => go(),
    async write(job, onWords) {
      jobs.push(job);
      onWords(first);
      await done;
      if (result.ok) onWords(result.text.split('\n')[0]);
      return result;
    },
  };
}

function rig(o: { jev: Jev; writer: Writer; open?: Pledge[] }) {
  const { events, emit } = recorder();
  const clock = fakeClock(NOW);
  let n = 0;
  const deps: TurnDeps = {
    inbox: recordingInbox(clock.now), jev: o.jev, writer: o.writer, emit, now: clock.now, zone: ZONE, names: NAMES, newId: () => `d${++n}`,
    pledges: () => o.open ?? [], after: (ms, fn) => { const h = clock.set(fn, ms); return () => clock.clear(h); },
  };
  return { deps, events, clock };
}

const around = (over: Partial<Around> = {}): Around => ({ talk: [], shows: 'nothing', spokeAgoMs: null, hushed: false, busy: false, before: null, incoming: null, ...over });
const start = (over: Partial<TurnStart> = {}): TurnStart => ({ held: false, lens: null, around: () => around(), ...over });

describe('a promise said again', () => {
  it('shows nothing when the judge\'s reading comes before its words: no pledging, no words, no dismiss', async () => {
    const writer = stepped('Send Leo', { ok: true, text: THREE('Send Leo the deck before Friday.', 'Leo', 'none') });
    const r = rig({ jev: judge({ judge: OVERHEARD, again: { [DECK.text]: 0.9 } }), writer, open: [DECK] });
    const end = new Turn(r.deps, start()).final(SAID);
    await flush();
    writer.finish();
    expect(await end).toEqual({ kind: 'nothing' });
    expect(r.events).toEqual([]);
  });

  it('shows nothing when its first words come before the reading: they wait for it, at most 400 ms', async () => {
    const jev = judge({ judge: OVERHEARD, again: { [DECK.text]: 0.9 } }, 'held');
    const writer = stepped('Send Leo', { ok: true, text: THREE('Send Leo the deck before Friday.', 'Leo', 'none') });
    const r = rig({ jev, writer, open: [DECK] });
    const end = new Turn(r.deps, start()).final(SAID);
    await flush();
    expect(writer.jobs).toHaveLength(1);
    await r.clock.advance(390);
    expect(r.events).toEqual([]);
    jev.let();
    await flush();
    writer.finish();
    expect(await end).toEqual({ kind: 'nothing' });
    await r.clock.advance(1_000);
    expect(r.events).toEqual([]);
  });

  it('asked for by name, it closes his card and shows nothing more', async () => {
    const writer = stepped('Send Leo', { ok: true, text: THREE('Send Leo the deck before Friday.', 'Leo', 'none') });
    const r = rig({ jev: judge({ judge: OVERHEARD, again: { [DECK.text]: 0.9 } }), writer, open: [DECK] });
    const end = new Turn(r.deps, start({ held: true })).final(SAID);
    await flush();
    writer.finish();
    await end;
    expect(kinds(r.events)).toEqual(['catch', 'heard', 'step', 'dismiss']);   // the step: finding Leo, whom the line names
    expect(r.events.at(-1)).toEqual({ t: 'dismiss', why: 'not_for_fidget' });
  });

  it('a reading later than 400 ms after its first words lets them go, as before: one read as said again in time is closed after them', async () => {
    const jev = judge({ judge: OVERHEARD, again: { [DECK.text]: 0.9 } }, 'held');
    const writer = stepped('Send Leo', { ok: true, text: THREE('Send Leo the deck before Friday.', 'Leo', 'none') });
    const r = rig({ jev, writer, open: [DECK] });
    const end = new Turn(r.deps, start()).final(SAID);
    await flush();
    await r.clock.advance(400);
    expect(r.events).toEqual([{ t: 'pledging', said: SAID }, { t: 'words', text: 'Send Leo' }]);
    writer.finish();
    await flush();
    jev.let();
    expect(await end).toEqual({ kind: 'nothing' });
    expect(kinds(r.events)).toEqual(['pledging', 'words', 'words', 'dismiss']);
  });

  it('a reading that fails lets its words go at once, and the promise is kept: a double is better than a promise lost', async () => {
    const writer = stepped('Send Leo', { ok: true, text: THREE('Send Leo the deck before Friday.', 'Leo', 'none') });
    const r = rig({ jev: judge({ judge: OVERHEARD }, 'fails'), writer, open: [DECK] });
    const end = new Turn(r.deps, start()).final(SAID);
    await flush();
    expect(kinds(r.events)).toEqual(['pledging', 'words']);
    writer.finish();
    expect(await end).toEqual({ kind: 'pledge' });
    expect(kinds(r.events)).toEqual(['pledging', 'words', 'words', 'pledge']);
  });
});

describe('a promise while others are open', () => {
  it('read as none of them: its words wait for the reading, then go out, and the rest as they come', async () => {
    const jev = judge({ judge: OVERHEARD, again: { [DECK.text]: 0.05 } }, 'held');
    const writer = stepped('Send Leo', { ok: true, text: THREE('Send Leo the contract by Friday.', 'Leo', 'none') });
    const r = rig({ jev, writer, open: [DECK] });
    const end = new Turn(r.deps, start()).final("And I'll send Leo the contract by Friday too.");
    await flush();
    expect(r.events).toEqual([]);
    jev.let();
    await flush();
    expect(r.events).toEqual([{ t: 'pledging', said: "And I'll send Leo the contract by Friday too." }, { t: 'words', text: 'Send Leo' }]);
    writer.finish();
    expect(await end).toEqual({ kind: 'pledge' });
    expect(kinds(r.events)).toEqual(['pledging', 'words', 'words', 'pledge']);
    expect(r.events.at(-1)).toMatchObject({ pledge: { text: 'Send Leo the contract by Friday.' } });
  });

  it('read as one of them but kept, for another person: its words come whole, right before the promise', async () => {
    const writer = stepped('Send Mia', { ok: true, text: THREE('Send Mia the deck by Friday.', 'Mia', 'none') });
    const r = rig({ jev: judge({ judge: OVERHEARD, again: { [DECK.text]: 0.9 } }), writer, open: [DECK] });
    const end = new Turn(r.deps, start()).final("I'll send Mia the deck by Friday.");
    await flush();
    expect(r.events).toEqual([]);
    writer.finish();
    expect(await end).toEqual({ kind: 'pledge' });
    expect(r.events).toEqual([
      { t: 'pledging', said: "I'll send Mia the deck by Friday." }, { t: 'words', text: 'Send Mia the deck by Friday.' },
      expect.objectContaining({ t: 'pledge', pledge: expect.objectContaining({ text: 'Send Mia the deck by Friday.', person: expect.objectContaining({ chat: 's_mia' }) }) }),
    ]);
  });

  it('a writer that fails while its words wait shows nothing, then or later', async () => {
    const writer = stepped('Send Leo', { ok: false, why: 'failed' });
    const r = rig({ jev: judge({ judge: OVERHEARD, again: { [DECK.text]: 0.9 } }, 'held'), writer, open: [DECK] });
    const end = new Turn(r.deps, start()).final(SAID);
    await flush();
    writer.finish();
    expect(await end).toEqual({ kind: 'nothing' });
    await r.clock.advance(2_000);
    expect(r.events).toEqual([]);
  });

  it('with none open, its words go out as they come, and the judge is not asked', async () => {
    const jev = judge({ judge: OVERHEARD }, 'held');
    const writer = stepped('Send Leo', { ok: true, text: THREE('Send Leo the deck by Friday.', 'Leo', 'none') });
    const r = rig({ jev, writer });
    const end = new Turn(r.deps, start()).final("I'll send Leo the deck by Friday.");
    await flush();
    expect(kinds(r.events)).toEqual(['pledging', 'words']);
    writer.finish();
    expect(await end).toEqual({ kind: 'pledge' });
    expect(jev.againAsked()).toBe(0);
  });
});

describe('a card held back until its writer has begun', () => {
  it('comes up whole at its first words, once, and is his own card from then on: a writer that breaks after them shows the error', async () => {
    const writer: Writer = {
      async write(_job, onWords) {
        onWords('Running ten');
        onWords('Running ten minutes late');
        throw new Error('the stream broke');
      },
    };
    const r = rig({ jev: judge({ judge: { for_fidget: 0.9, verb: 'tell', person: 's_mia' } }), writer });
    expect(await new Turn(r.deps, start()).final("Tell Mia I'm ten minutes late.")).toEqual({ kind: 'nothing' });
    expect(kinds(r.events)).toEqual(['catch', 'heard', 'person', 'words', 'words', 'error']);
    expect(r.events[0]).toEqual({ t: 'catch', kind: 'tell' });
    expect(r.events.at(-1)).toEqual({ t: 'error', kind: 'engine' });
  });
});

// ---- a message read for a promise: with what it answers and the chat just before it ----

const ANNA = { name: 'Anna Virtanen', network: 'telegram', chat: 's_anna', lastAt: null, unread: 0 };

function keepDeps(inbox: Inbox, writer: Writer): KeepDeps {
  let n = 0;
  return { inbox, writer, jev: judge({}), now: () => NOW, zone: ZONE, names: NAMES, newId: () => `p${++n}`, open: () => [] };
}

describe('a message read for a promise', () => {
  it('one the wearer sent: its writer gets the message of theirs it answers, as its draft named it, and not the chat', async () => {
    const inbox = recordingInbox(() => NOW);
    const sent = await inbox.send('s_anna', "I'll be there at six.", 'k1');
    const theirs = (await inbox.messages('s_anna', 100)).find((m) => !m.mine)!;
    const writer = scriptedWriter({ words: ['Skip.'] });
    await pledgeInMessage(keepDeps(inbox, writer), { from: 'sent', other: ANNA, text: "I'll be there at six.", at: NOW, id: sent.id, answers: bubble(theirs) });
    const job = writer.jobs[0];
    expect(job.kind === 'pledge' && job.answers).toEqual({ from: theirs.from, text: theirs.text, at: theirs.at, mine: false });
    expect(job).not.toHaveProperty('chat');
    expect(job).toMatchObject({ kind: 'pledge', said: "I'll be there at six.", voice: 'wearer', from: 'sent', to: 'Anna Virtanen', talk: [] });
    expect(inbox.reads).toEqual([{ chat: 's_anna', limit: 100 }]);   // only this test's own read: the chat is not read for it
  });

  it('one the wearer sent that answers none of their messages is read on its own', async () => {
    const inbox = recordingInbox(() => NOW);
    const writer = scriptedWriter({ words: ['Skip.'] });
    await pledgeInMessage(keepDeps(inbox, writer), { from: 'sent', other: ANNA, text: "We'll both be there.", at: NOW, answers: null });
    expect(writer.jobs[0]).not.toHaveProperty('chat');
    expect(writer.jobs[0]).not.toHaveProperty('answers');
  });

  it('one that came in: the chat just before it, oldest first, without it, and nothing it answers', async () => {
    const inbox = recordingInbox(() => NOW);
    const read = await inbox.messages('s_anna', 100);   // newest first
    const newest = read[0];
    const writer = scriptedWriter({ words: ['Skip.'] });
    await pledgeInMessage(keepDeps(inbox, writer), { from: 'message', other: ANNA, text: newest.text, at: new Date(newest.at), id: newest.id });
    const job = writer.jobs[0];
    expect(job.kind === 'pledge' && job.chat).toEqual(read.slice(1, 7).reverse().map(({ from, text, at, mine }) => ({ from, text, at, mine })));
    expect(job.kind === 'pledge' && job.answers).toBeUndefined();
  });

  it('a chat that cannot be read leaves a message that came in to be read on its own, and its promise is still kept', async () => {
    const inbox = recordingInbox(() => NOW, { fail: { messages: new Error('the inbox is down') } });
    const writer = scriptedWriter({ words: ['Anna brings'], result: { ok: true, text: THREE('Anna brings your charger back tomorrow.', 'Anna', '2026-11-25T09:00', 'wearer') } });
    const pledge = await pledgeInMessage(keepDeps(inbox, writer), { from: 'message', other: ANNA, text: "I'll bring your charger back tomorrow.", at: NOW, id: 'm1' });
    expect(writer.jobs[0]).not.toHaveProperty('chat');
    expect(pledge).toMatchObject({ text: 'Anna brings your charger back tomorrow.', mine: false, from: 'message' });
  });

  it('through a session: a sent draft carries to its promise writer the message the draft answered', async () => {
    const clock = fakeClock(NOW);
    const { events, emit } = recorder();
    const inboxes: ReturnType<typeof recordingInbox>[] = [];
    const anthropic = fakeAnthropic([{ words: ["answers: 9\nI'll be there at six."] }, { words: ['Skip.'] }]);
    const deps: SessionDeps = {
      anthropic, jevKey: 'jk_test', fetch: jevFetch({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_anna' } }), emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
      newId: () => 'd1', sampleOff: false, callBudget: 1000, hedgeMs: 60_000, jevAllowed: async () => true, earlyCatch: false,
      makeInbox: () => { const inbox = recordingInbox(clock.now); inboxes.push(inbox); return inbox; },
      connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
    };
    const session = new Session(deps);
    await session.onText(JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: ZONE, picked: [] }));
    const hers = (await inboxes[0].messages('s_anna', 1))[0];
    await session.onText(JSON.stringify({ t: 'say', text: "Tell Anna I'll be there at six." }));
    const [draft] = events.flatMap((e) => (e.t === 'draft' ? [e] : []));
    expect(draft.answers?.text).toBe(hers.text);
    await session.onText(JSON.stringify({ t: 'send', draft: draft.id }));
    await clock.advance(10);
    const asked = ((anthropic.calls[1].messages as { content: string }[])[0]).content;
    expect(asked).toContain('In a message the wearer sent to «Anna Virtanen»: «I\'ll be there at six.»');
    expect(asked).toContain(`It answers their message of ${when(hers.at, ZONE)}: «${hers.text}»`);
    expect(asked).not.toContain('The chat just before it');
  });
});

describe('what the promise writer is told', () => {
  it('an hour with no am or pm is the one people mean, in the waking day, and nothing it was not told goes in the promise', () => {
    const s = systemFor('pledge');
    for (const part of ['the hour people mean', 'one of the waking day', '15:00 for "at 3"', '18:00 for "at six"', 'never 03:00', '"at 3" said at 22:00 is 15:00 tomorrow', '"at 8" said at 14:05 is 20:00 today', 'never a place, a reason or a thing nobody gave']) {
      expect(s).toContain(part);
    }
    expect(s).not.toContain('the next time that hour comes round');
    expect(s).not.toMatch(/pledge|\bAI\b|—/i);
  });

  it('reads a message by what came before it, and keeps only what the message itself commits to', () => {
    expect(systemFor('pledge')).toContain('For a message that came in, what was written before it is the chat just before it; for one the wearer sent, the message of theirs it answers, when it answers one.');
    expect(systemFor('pledge')).toContain('the promise is only what the message itself commits to, never one of the messages before it');
    const job: WriteJob = {
      kind: 'pledge', said: "I'll be there at seven.", voice: 'wearer', from: 'sent', to: 'Kim Berg', talk: [], now: '2026-11-25T12:05:00Z', names: [],
      answers: { from: 'Kim Berg', text: 'Still on for seven » tonight?', at: '2026-11-25T11:00:00Z', mine: false },
    };
    const u = userFor(job, 'UTC');
    expect(u).toContain('In a message the wearer sent to «Kim Berg»: «I\'ll be there at seven.»\nIt answers their message of Wed, 25 Nov 2026, 11:00: «Still on for seven " tonight?»');
    const came = userFor({
      ...job, voice: 'other', from: 'message', said: 'Sure, will do » tonight!', answers: undefined,
      chat: [{ from: 'You', text: 'Can you send me the recipe?', at: '2026-11-24T10:00:00Z', mine: true }, { from: 'Kim Berg', text: 'Which one?', at: '2026-11-24T10:05:00Z', mine: false }],
    }, 'UTC');
    expect(came).toContain('In a message «Kim Berg» sent to the wearer: «Sure, will do " tonight!»\n\nThe chat just before it, oldest first:\n- The wearer, Tue, 24 Nov 2026, 10:00: «Can you send me the recipe?»\n- «Kim Berg», Tue, 24 Nov 2026, 10:05: «Which one?»');
    const heard = userFor({ ...job, from: 'talk', to: null, answers: undefined }, 'UTC');
    expect(heard).not.toContain('It answers');
    expect(heard).not.toContain('The chat just before it');
  });
});

describe('what the judge is asked of a promise', () => {
  it('holds a promise worded from the other side, with the speaker the one who gives it, and leaves what happens to someone with nobody promising it', () => {
    const q = judgeQuestions([], {}).pledge;
    expect(q.type).toBe('noul');
    const criteria = (q.type === 'noul' ? q.criteria : undefined) ?? { true: '', false: '' };
    expect(criteria.true).toContain('the same promise said from the other person\'s side, with the speaker as the one who gives or does it, as in "Kim gets the van back from me by Monday"');
    expect(criteria.false).toContain('something that happens to someone with nobody promising it, as in "Kim gets paid on Friday"');
    for (const kept of ['"I\'ll send you the deck by Friday"', '"Alex will pay me back tomorrow"', 'asking the assistant to remind them']) expect(criteria.true).toContain(kept);
    for (const left of ['"I\'ll get the door"', '"I\'ll go for a run tomorrow"', '"She\'ll call him"']) expect(criteria.false).toContain(left);
  });
});
