// The wearer's voice beside a waiting draft: a change confirm reads, a change that comes to nothing, and the draft as it comes back.
import { describe, expect, it } from 'vitest';
import { LIFE_MS, readMs, type ServerEvent } from '@fidget/shared';
import { DRAFT_LIFE_MS, Session, type SessionDeps } from '../src/engine/session';
import { ASK_WORDS_BAR, EDIT_SCREEN, Turn, type Around, type TurnDeps, type TurnStart } from '../src/engine/turn';
import { decide, type Signals } from '../src/engine/world';
import { BAR } from '../src/jev/questions';
import { createWriter, type AnthropicLike, type StreamLike, type Writer } from '../src/writer/claude';
import { claudeStreams, wrote, type ClaudeScript } from './fake-stream';
import { systemFor, userFor, type WriteJob } from '../src/writer/prompts';
import {
  NAMES, NOW, ZONE, fakeAnthropic, fakeClock, flush, jevFetch, recorder, recordingInbox, samplePerson, scriptedJev, scriptedWriter,
  type InboxScript, type JevScript, type RecordingInbox, type WriteScript,
} from './fakes';

const kinds = (events: ServerEvent[]) => events.map((e) => e.t);
const drafts = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'draft' ? [e] : []));
const OLD = "I'm ten minutes late.";

// ---- a turn on its own ----

function turnRig(opts: JevScript & { writes?: WriteScript[] }) {
  const { events, emit } = recorder();
  const jev = scriptedJev(opts);
  const writer = scriptedWriter(opts.writes ?? {});
  const inbox = recordingInbox(() => NOW);
  let n = 0;
  const deps: TurnDeps = { inbox, jev, writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => `d${++n}` };
  return { deps, events, writer, jev };
}

/** The draft to Mia waits, written whole a few seconds ago from the line before, and may be sent or dropped by voice. */
async function waitsFor(over: Partial<Around> = {}): Promise<() => Around> {
  const mia = await samplePerson('s_mia');
  const talk90 = [{ who: 'self' as const, text: "Tell Mia I'm ten minutes late.", at: NOW.getTime() - 4_000 }];
  return () => ({ talk: talk90, talk90, shows: 'draft', spokeAgoMs: 4_000, hushed: false, busy: true, before: null, incoming: null, draft: { person: mia, text: OLD }, sendable: true, ...over });
}

const start = (over: Partial<TurnStart> = {}): TurnStart => ({ held: false, lens: null, ...over });
const confirms = (w: { jobs: { kind: string }[] }) => w.jobs.filter((j) => j.kind === 'confirm');
/** "Make it twenty." just after the line that wrote the draft, as the judge reads it with the talk: a change under its own bar. */
const TWENTY: JevScript['judge'] = { for_fidget: 0.75, verb: 'tell', person: 'none', edits: 0.38, sends: 0.1, drops: 0.1, new_message: 0.14 };

describe('a change confirm reads: "Make it twenty."', () => {
  it('a line the judge reads as a change under its bar goes to confirm, and Change. writes the draft again, shown whole', async () => {
    const { deps, events, writer } = turnRig({ judge: TWENTY, writes: [{ words: ['Change.'] }, { words: ["I'm twenty minutes late."] }] });
    const end = await new Turn(deps, start({ around: await waitsFor() })).final('Make it twenty.');
    expect(writer.jobs.map((j) => j.kind)).toEqual(['confirm', 'tell']);
    expect(writer.jobs[1]).toMatchObject({ kind: 'tell', said: 'Make it twenty.', to: 'Mia Korhonen', draft: OLD });
    expect(end).toMatchObject({ kind: 'draft', text: "I'm twenty minutes late.", person: { chat: 's_mia' } });
    // Overheard, nothing lights until the change is written and checked; then the card comes whole.
    expect(kinds(events)).toEqual(['catch', 'heard', 'person', 'words', 'draft']);
    expect(events[0]).toEqual({ t: 'catch', kind: 'tell' });
  });

  it('confirm\'s Leave. leaves it: nothing is written and nothing lights', async () => {
    const { deps, events, writer } = turnRig({ judge: TWENTY, writes: [{ words: ['Leave.'] }, { words: ["I'm twenty minutes late."] }] });
    expect(await new Turn(deps, start({ around: await waitsFor() })).final('Make it twenty.')).toEqual({ kind: 'nothing' });
    expect(writer.jobs.map((j) => j.kind)).toEqual(['confirm']);
    expect(events).toEqual([]);
  });

  it(`under the change's screen (${EDIT_SCREEN}), with a send and a drop under theirs, confirm is not asked`, async () => {
    const { deps, events, writer } = turnRig({ judge: { ...TWENTY, edits: EDIT_SCREEN - 0.01 }, writes: [{ words: ['Change.'] }] });
    expect(await new Turn(deps, start({ around: await waitsFor() })).final('Make it twenty.')).toEqual({ kind: 'nothing' });
    expect(confirms(writer)).toEqual([]);
    expect(events).toEqual([]);
  });

  it('the screen is a bar on the judge\'s score, not on the words: the same words read lower stay dark, any words read as a change go', async () => {
    for (const [line, edits, asked] of [['Make it twenty.', EDIT_SCREEN - 0.05, 0], ['Hmm, twenty would be nicer, I think.', EDIT_SCREEN + 0.01, 1]] as const) {
      const { deps, writer } = turnRig({ judge: { ...TWENTY, edits }, writes: [{ words: ['Leave.'] }] });
      await new Turn(deps, start({ around: await waitsFor() })).final(line);
      expect(confirms(writer), line).toHaveLength(asked);
    }
  });

  it('typed, with confirm\'s Change., it changes the draft: no new message is asked of a held line, and the tell rewrites the draft', async () => {
    const { deps, writer, jev } = turnRig({ judge: { ...TWENTY, for_fidget: 0.4 }, writes: [{ words: ['Change.'] }, { words: ["I'm twenty minutes late."] }] });
    const end = await new Turn(deps, start({ held: true, around: await waitsFor() })).final('Make it twenty.');
    expect(jev.calls[0].questions).not.toHaveProperty('new_message');
    expect(writer.jobs.map((j) => j.kind)).toEqual(['confirm', 'tell']);
    expect(writer.jobs[1]).toMatchObject({ draft: OLD });
    expect(end).toMatchObject({ kind: 'draft', text: "I'm twenty minutes late." });
  });

  it('a change confirm read that the judge then refuses twice ends unchanged: overheard, with nothing out', async () => {
    const { deps, events, writer } = turnRig({
      judge: TWENTY, rewritten: { 'Make it twenty.': 0.05 }, writes: [{ words: ['Change.'] }, { words: ['Make it twenty.'] }],
    });
    expect(await new Turn(deps, start({ around: await waitsFor() })).final('Make it twenty.')).toEqual({ kind: 'unchanged' });
    expect(writer.jobs.map((j) => j.kind)).toEqual(['confirm', 'tell', 'tell']);
    expect(events).toEqual([]);
  });

  it('while confirm decides, the line is weighing, not writing: another line is still read for a send; Change. makes it writing by the time it is weighed', async () => {
    for (const [word, writes] of [['Change.', true], ['Leave.', false]] as const) {
      const { deps, writer } = turnRig({ judge: TWENTY, writes: [{ words: [word], hold: true }, { words: ["I'm twenty minutes late."] }] });
      const turn = new Turn(deps, start({ around: await waitsFor() }));
      const done = turn.final('Make it twenty.');
      while (writer.jobs.length === 0) await flush();
      expect(turn.weighing, word).toBe(true);
      expect(turn.writing, word).toBe(false);
      let then: boolean | null = null;
      void turn.weighed.then(() => { then = turn.writing; });
      await flush();
      expect(then, word).toBeNull();
      writer.release();
      await done;
      expect(then, word).toBe(writes);
      expect(turn.weighing, word).toBe(false);
    }
  });

  it('a line confirm is not asked about is never weighing', async () => {
    const { deps, writer } = turnRig({ judge: { ...TWENTY, edits: EDIT_SCREEN - 0.01 }, writes: [{ words: ['Change.'], hold: true }] });
    const turn = new Turn(deps, start({ around: await waitsFor() }));
    const done = turn.final('Make it twenty.');
    await flush();
    expect(confirms(writer)).toEqual([]);
    expect(turn.weighing).toBe(false);
    await done;
  });

  it('confirm is told it may say Change., for a change in any words, and the rest of what it may say stands', () => {
    const s = systemFor('confirm');
    expect(s).toMatch(/Reply with exactly one of: Send\. Drop\. Ask\. Change\. .*Leave\./u);
    expect(s).toContain('Change. when the wearer is telling the assistant to change what this message says, in any words, however short');
    expect(s).toMatch(/Reply with Send\., Drop\., Ask\., Change\., .*or Leave\. only\./u);
    expect(s).not.toContain('a change to it, or what someone said');
  });
});

describe('decide: confirm\'s Change.', () => {
  const base = (answers: Record<string, unknown>, over: Partial<Signals> = {}): Signals => ({
    answers: { for_fidget: { noul: 0.7 }, ...answers }, voice: 'self', held: false, nameAlone: false, saysName: false, person: false, stranger: false,
    shows: 'draft', spokeAgoMs: 3_000, hushed: false, busy: true, follow: null, incoming: false, drafting: true, sendable: true, ...over,
  });
  const under = { edits: { noul: BAR.edits - 0.2 } };

  it('is a change, overheard or spoken to him, where the judge alone read under the change\'s bar', () => {
    expect(decide(base(under, { followup: 'change' }))).toEqual({ act: 'tell', overheard: true, edit: true });
    expect(decide(base(under, { followup: 'change', held: true }))).toEqual({ act: 'tell', overheard: false, edit: true });
    expect(decide(base(under, { followup: 'leave' }))).not.toMatchObject({ edit: true });
  });

  it('counts only for a line read for what it does with the draft, and never for another voice', () => {
    expect(decide(base(under, { followup: 'change', sendable: undefined }))).not.toMatchObject({ edit: true });
    expect(decide(base(under, { followup: 'change', voice: 'other', drafting: false }))).not.toMatchObject({ edit: true });
  });

  it('is never a question about the draft itself', () => {
    expect(decide(base({ ...under, about_draft: { noul: 0.9 } }, { followup: 'change' }))).toEqual({ act: 'tell', overheard: true, edit: true });
  });
});

// ---- a session ----

type Options = JevScript & InboxScript & { lines?: { words: string[]; hold?: boolean }[]; confirm?: string; anthropic?: AnthropicLike; slowWriter?: true };   // slowWriter: no limit on a writer request
const HELLO = '{"t":"hello","v":1,"mode":"sample","listen":"always","zone":"Europe/Helsinki","picked":[]}';
const say = (text: string) => JSON.stringify({ t: 'say', text });
const heard = (text: string) => JSON.stringify({ t: 'say', text, heard: true, who: 'self' });
const send = (draft: string) => JSON.stringify({ t: 'send', draft });

async function sample(given: Options & { hello?: string; callBudget?: number }) {
  const script = { ...given };
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const fetch = jevFetch(script);
  const anthropic = script.anthropic ?? fakeAnthropic(script.lines ?? [], () => script.confirm);
  let inbox: RecordingInbox | null = null;
  let n = 0;
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: script.callBudget ?? 1000, hedgeMs: 60_000, earlyCatch: false, jevAllowed: async () => true,
    makeInbox: () => { inbox = recordingInbox(clock.now, script); return inbox; },
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
    ...(script.slowWriter ? { writerLimits: { firstEventMs: Infinity, eventGapMs: Infinity } } : {}),
  };
  const session = new Session(deps);
  await session.onText(script.hello ?? HELLO);
  return { session, events, clock, fetch, anthropic, script, get sends() { return inbox?.sends ?? []; } };
}

/** A session with the draft to Mia waiting, written from a typed line and answering her "Are you on your way?". */
async function withDraft(over: Options = {}) {
  const s = await sample({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, lines: [{ words: [`answers: 10\n${OLD}`] }], ...over });
  await s.session.onText(say("Tell Mia I'm ten minutes late."));
  const d = drafts(s.events)[0];
  expect(d).toMatchObject({ id: 'd1', text: OLD, answers: { text: 'Are you on your way?' } });
  return { ...s, d };
}

describe('the draft that waits, when a change comes to nothing', () => {
  it('typed and refused twice: the old draft comes back to the lens as it was first shown, the same id, and a tap sends it', async () => {
    const s = await withDraft({ lines: [{ words: [`answers: 10\n${OLD}`] }, { words: ['Make it twenty.'] }], confirm: 'Change.', rewritten: { 'Make it twenty.': 0.05 } });
    s.script.judge = { ...TWENTY, for_fidget: 0.4 };
    await s.clock.advance(4_000);
    const mark = s.events.length;
    await s.session.onText(say('Make it twenty.'));
    const after = s.events.slice(mark);
    expect(kinds(after)).toEqual(['catch', 'heard', 'person', 'step', 'draft']);
    expect(after.at(-1)).toEqual({ ...s.d, age: 4_000 });
    await s.session.onText(send(s.d.id));
    expect(s.sends).toEqual([{ chat: 's_mia', text: OLD, key: s.d.id }]);
  });

  it('it waits for the rest of its minute only: past its first minute, a send is refused', async () => {
    const s = await withDraft({ lines: [{ words: [`answers: 10\n${OLD}`] }, { words: ['Make it twenty.'] }], confirm: 'Change.', rewritten: { 'Make it twenty.': 0.05 } });
    s.script.judge = { ...TWENTY, for_fidget: 0.4 };
    await s.clock.advance(20_000);
    await s.session.onText(say('Make it twenty.'));
    expect(drafts(s.events).at(-1)).toMatchObject({ id: s.d.id, age: 20_000 });
    await s.clock.advance(DRAFT_LIFE_MS - 20_000);
    await s.session.onText(send(s.d.id));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    expect(s.sends).toEqual([]);
  });

  it('overheard and refused: nothing of the line goes out, and the draft still waits, its id unchanged', async () => {
    const s = await withDraft({ lines: [{ words: [`answers: 10\n${OLD}`] }, { words: ['Make it twenty.'] }], confirm: 'Change.', rewritten: { 'Make it twenty.': 0.05 } });
    s.script.judge = TWENTY;
    const mark = s.events.length;
    await s.session.onText(heard('Make it twenty.'));
    await flush();
    expect(s.events.slice(mark)).toEqual([]);
    await s.session.onText(send(s.d.id));
    expect(s.sends).toEqual([{ chat: 's_mia', text: OLD, key: s.d.id }]);
  });

  it('heard and made: the changed draft takes the old one\'s place, which can no longer be sent', async () => {
    const s = await withDraft({ lines: [{ words: [`answers: 10\n${OLD}`] }, { words: ["I'm twenty minutes late."] }], confirm: 'Change.' });
    s.script.judge = TWENTY;
    await s.session.onText(heard('Make it twenty.'));
    await flush();
    const changed = drafts(s.events).at(-1)!;
    expect(changed).toMatchObject({ text: "I'm twenty minutes late.", person: { chat: 's_mia' } });
    expect(changed.id).not.toBe(s.d.id);
    expect(changed).not.toHaveProperty('age');
    await s.session.onText(send(s.d.id));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    await s.session.onText(send(changed.id));
    expect(s.sends).toEqual([{ chat: 's_mia', text: "I'm twenty minutes late.", key: changed.id }]);
  });
});

// ---- the same message to someone else ----

/** "Send it to Anna instead." beside the draft to Mia, as the judge reads it: a change, Anna picked, no send. */
const TO_ANNA: JevScript['judge'] = { for_fidget: 0.98, verb: 'tell', person: 's_anna', edits: 0.75, sends: 0.04, drops: 0.2, new_message: 0.2 };

describe('"Send it to Anna instead.": the same message to the person the judge picked, as a new draft', () => {
  it('confirm\'s Redirect. writes the draft that waits to Anna, with her chat, and ends in a draft to her, never a send', async () => {
    const { deps, events, writer } = turnRig({ judge: TO_ANNA, writes: [{ words: ['Redirect.'] }, { words: ["I'm ten minutes late."] }] });
    const end = await new Turn(deps, start({ around: await waitsFor() })).final('Send it to Anna instead.');
    expect(writer.jobs.map((j) => j.kind)).toEqual(['confirm', 'tell']);
    const job = writer.jobs[1];
    expect(job).toMatchObject({ kind: 'tell', said: OLD, to: 'Anna Virtanen' });
    expect(job).not.toHaveProperty('draft');
    expect(job.kind === 'tell' && job.chat.some((m) => m.text === 'Are we still on for 6 tonight?')).toBe(true);
    expect(end).toMatchObject({ kind: 'draft', person: { chat: 's_anna' }, text: OLD });
    expect(events.at(-1)).toMatchObject({ t: 'draft', person: { chat: 's_anna' } });
    expect(kinds(events)).not.toContain('sendit');
  });

  it('the judge\'s pick alone never moves a message: with confirm\'s Change., the change is to the draft\'s own person', async () => {
    const { deps, writer } = turnRig({ judge: TO_ANNA, writes: [{ words: ['Change.'] }, { words: ["I'm ten minutes late, Anna."] }] });
    const end = await new Turn(deps, start({ around: await waitsFor() })).final('Send it to Anna instead.');
    expect(writer.jobs[1]).toMatchObject({ kind: 'tell', to: 'Mia Korhonen', draft: OLD });
    expect(end).not.toMatchObject({ person: { chat: 's_anna' } });
  });

  it('with nobody else picked, overheard, it ends dark and writes nothing; typed, the card says whom it could not find', async () => {
    for (const person of ['s_mia', 'none']) {
      const { deps, events, writer } = turnRig({ judge: { ...TO_ANNA, person }, writes: [{ words: ['Redirect.'] }] });
      expect(await new Turn(deps, start({ around: await waitsFor() })).final('Send it to her instead.'), person).toEqual({ kind: 'nothing' });
      expect(writer.jobs.map((j) => j.kind), person).toEqual(['confirm']);
      expect(events, person).toEqual([]);
    }
    const { deps, events } = turnRig({ judge: { ...TO_ANNA, person: 'none', unlisted: 0.95 }, writes: [{ words: ['Redirect.'] }] });
    expect(await new Turn(deps, start({ held: true, around: await waitsFor() })).final('Send it to Bob instead.')).toEqual({ kind: 'nothing' });
    expect(events.at(-1)).toEqual({ t: 'notfound', person: null, name: 'Bob' });
  });

  it('confirm is told what Redirect. is, a send is to the person the message is written to, and someone else is no longer a Leave.', () => {
    const s = systemFor('confirm');
    expect(s).toContain('Reply with exactly one of: Send. Drop. Ask. Change. Redirect. Leave.');
    expect(s).toContain('Redirect. when the wearer wants this same message to go to someone else instead of the person it is written to, not as well, in any words');
    expect(s).toContain('send this message now, as it is, to the person it is written to, in any words');
    expect(s).not.toContain('sending it later or to someone else');
    expect(s).toContain('sending it later or to someone as well');
  });

  it('decide: Redirect. is a tell to someone else, overheard or spoken to him, for the wearer\'s line read for the draft only', () => {
    const base = (over: Partial<Signals> = {}): Signals => ({
      answers: { for_fidget: { noul: 0.98 }, edits: { noul: 0.2 }, sends: { noul: 0.9 } }, voice: 'self', held: false, nameAlone: false, saysName: false, person: true,
      stranger: false, shows: 'draft', spokeAgoMs: 3_000, hushed: false, busy: true, follow: null, incoming: false, drafting: true, sendable: true, followup: 'redirect', ...over,
    });
    expect(decide(base())).toEqual({ act: 'tell', overheard: true, redirect: true });
    expect(decide(base({ held: true }))).toEqual({ act: 'tell', overheard: false, redirect: true });
    expect(decide(base({ sendable: undefined }))).not.toMatchObject({ redirect: true });
    expect(decide(base({ voice: 'other', drafting: false }))).not.toMatchObject({ redirect: true });
  });
});

describe('"Send it to Anna instead." in a session', () => {
  it('a new draft to Anna takes the lens, the draft to Mia goes, and nothing is sent until Anna\'s is tapped', async () => {
    const s = await withDraft({ lines: [{ words: [`answers: 10\n${OLD}`] }, { words: ["answers: none\nI'm ten minutes late."] }], confirm: 'Redirect.' });
    s.script.judge = TO_ANNA;
    const mark = s.events.length;
    await s.session.onText(heard('Send it to Anna instead.'));
    await flush();
    const after = s.events.slice(mark);
    expect(kinds(after)).not.toContain('sendit');
    const anna = drafts(after);
    expect(anna).toHaveLength(1);
    expect(anna[0]).toMatchObject({ person: { chat: 's_anna' }, text: OLD });
    expect(anna[0].id).not.toBe(s.d.id);
    await s.clock.advance(30_000);
    expect(s.sends).toEqual([]);
    await s.session.onText(send(s.d.id));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    await s.session.onText(send(anna[0].id));
    expect(s.sends).toEqual([{ chat: 's_anna', text: OLD, key: anna[0].id }]);
  });
});

// ---- a request to write, with no words ----

const TEXT_SOPHIA: JevScript['judge'] = { for_fidget: 0.98, verb: 'tell', person: 's_sophia' };

describe('"Text Sophia.": he asks what to tell her, overheard too', () => {
  it('the judge read a request to write and the writer has no words: the card asks, and the next words are the message', async () => {
    const { deps, events } = turnRig({ judge: TEXT_SOPHIA, writes: [{ words: ['Nothing to send.'] }] });
    const turn = new Turn(deps, start());
    expect(await turn.final('Text Sophia.')).toMatchObject({ kind: 'answer', person: { chat: 's_sophia' } });
    expect(kinds(events)).toEqual(['catch', 'heard', 'person', 'answer']);
    expect(events[0]).toEqual({ t: 'catch', kind: 'tell' });
    expect(events.at(-1)).toMatchObject({ t: 'answer', text: 'What should I tell Sophia?', source: null });
    expect(turn.answered).toMatchObject({ tell: true, person: { chat: 's_sophia' } });

    // Said next, a promise in its words is the message he asked for, not a promise to keep.
    const next = turnRig({ judge: { for_fidget: 0.3, verb: 'none', person: 'none', follows: 0.9, pledge: 0.9 }, writes: [{ words: ["I'll bring the music on Saturday."] }] });
    const around = (): Around => ({ talk: [], shows: 'answer', spokeAgoMs: 3_000, hushed: false, busy: false, before: turn.answered, incoming: null });
    const end = await new Turn(next.deps, start({ around })).final("That I'll bring the music on Saturday.");
    expect(end).toMatchObject({ kind: 'draft', person: { chat: 's_sophia' }, text: "I'll bring the music on Saturday." });
    expect(next.writer.jobs.map((j) => j.kind)).toEqual(['tell']);
    expect(kinds(next.events)).not.toContain('pledge');
  });

  it(`overheard, he asks only when the judge is sure the line is for him (${ASK_WORDS_BAR}): a plan it reads as a tell stays dark; spoken to him, he asks`, async () => {
    const PLAN: JevScript['judge'] = { for_fidget: 0.74, verb: 'tell', person: 's_jonas' };
    const heardIt = turnRig({ judge: PLAN, writes: [{ words: ['Nothing to send.'] }] });
    expect(await new Turn(heardIt.deps, start()).final('I need to tell Jonas about the folder.')).toEqual({ kind: 'nothing' });
    expect(heardIt.events).toEqual([]);
    const typed = turnRig({ judge: PLAN, writes: [{ words: ['Nothing to send.'] }] });
    expect(await new Turn(typed.deps, start({ held: true })).final('I need to tell Jonas about the folder.')).toMatchObject({ kind: 'answer', person: { chat: 's_jonas' } });
    expect(typed.events.at(-1)).toMatchObject({ t: 'answer', text: 'What should I tell Jonas?' });
  });

  it('a plan to write later is no request in the judge\'s reading: nothing is written and nothing lights', async () => {
    const { deps, events, writer } = turnRig({ judge: { for_fidget: 0.2, verb: 'none', person: 's_mia' }, writes: [{ words: ['Nothing to send.'] }] });
    expect(await new Turn(deps, start()).final('I should text Mia later.')).toEqual({ kind: 'nothing' });
    expect(writer.jobs).toEqual([]);
    expect(events).toEqual([]);
  });

  it('only a request: overheard, the answer to a message on the lens with no words for it still ends dark', async () => {
    const mia = await samplePerson('s_mia');
    const around = (): Around => ({ talk: [], shows: 'incoming', spokeAgoMs: 2_000, hushed: false, busy: false, before: null, incoming: { person: mia, text: 'Are you on your way?' } });
    const { deps, events } = turnRig({ judge: { for_fidget: 0.3, verb: 'none', person: 'none', replies: 0.9 }, writes: [{ words: ['Nothing to send.'] }] });
    expect(await new Turn(deps, start({ around })).final('Hmm, let me think.')).toEqual({ kind: 'nothing' });
    expect(events).toEqual([]);
  });
});

describe('"Text Sophia." in a session', () => {
  it('heard, then the words: a draft to Sophia, and no promise kept', async () => {
    const s = await sample({ judge: TEXT_SOPHIA, lines: [{ words: ['answers: none\nNothing to send.'] }, { words: ["answers: none\nI'll bring the music on Saturday."] }] });
    await s.session.onText(heard('Text Sophia.'));
    await flush();
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: 'What should I tell Sophia?' });
    await s.clock.advance(4_000);
    s.script.judge = { for_fidget: 0.3, verb: 'none', person: 'none', follows: 0.9, pledge: 0.9 };
    await s.session.onText(heard("That I'll bring the music on Saturday."));
    await flush();
    expect(drafts(s.events)).toEqual([expect.objectContaining({ person: expect.objectContaining({ chat: 's_sophia' }), text: "I'll bring the music on Saturday." })]);
    expect(kinds(s.events)).not.toContain('pledge');
    expect(kinds(s.events)).not.toContain('pledging');
  });
});

describe('"Just text Anna." said to a friend: its writer reads who a request with no words was said to', () => {
  const FRIEND_ASKS = [{ who: 'other' as const, text: 'Who should I ask about the party?', at: NOW.getTime() - 2_000 }];
  /** As the judge read it live after the friend's question: surely for him, and a request to write. */
  const JUST_TEXT: JevScript['judge'] = { for_fidget: 0.92, verb: 'tell', person: 's_anna' };
  const afterFriend = (): Around => ({ talk: FRIEND_ASKS, talk90: FRIEND_ASKS, shows: 'nothing', spokeAgoMs: 30_000, hushed: false, busy: false, before: null, incoming: null });

  it('overheard and read surely as a request, it is written as overheard, with the talk: its writer\'s Skip. ends dark, with nothing lit', async () => {
    const { deps, events, writer } = turnRig({ judge: JUST_TEXT, writes: [{ words: ['Skip.'] }] });
    expect(await new Turn(deps, start({ around: afterFriend })).final('Just text Anna.')).toEqual({ kind: 'nothing' });
    expect(writer.jobs).toEqual([expect.objectContaining({ kind: 'tell', to: 'Anna Virtanen', overheard: true, talk: [{ who: 'other', text: 'Who should I ask about the party?' }] })]);
    expect(events).toEqual([]);
  });

  it('read as asked of him, "Nothing to send." still asks: "Text Sophia." overheard just after a friend\'s remark', async () => {
    const remark = [{ who: 'other' as const, text: 'Nice weather today.', at: NOW.getTime() - 3_000 }];
    const around = (): Around => ({ ...afterFriend(), talk: remark, talk90: remark });
    const { deps, events, writer } = turnRig({ judge: TEXT_SOPHIA, writes: [{ words: ['Nothing to send.'] }] });
    expect(await new Turn(deps, start({ around })).final('Text Sophia.')).toMatchObject({ kind: 'answer', person: { chat: 's_sophia' } });
    expect(writer.jobs[0]).toMatchObject({ kind: 'tell', overheard: true });
    expect(events.at(-1)).toMatchObject({ t: 'answer', text: 'What should I tell Sophia?' });
  });

  it('only where a line with no words would be asked about and someone else spoke: alone, typed, or under the bar, it is not written as overheard', async () => {
    const mine = [{ who: 'self' as const, text: 'Right, the party.', at: NOW.getTime() - 3_000 }];
    const cases: [string, TurnStart, number][] = [
      ['nothing said before', start(), 0.92],
      ['only the wearer spoke', start({ around: () => ({ ...afterFriend(), talk: mine, talk90: mine }) }), 0.92],
      ['typed', start({ held: true, around: afterFriend }), 0.92],
      ['under the bar', start({ around: afterFriend }), ASK_WORDS_BAR - 0.01],
    ];
    for (const [what, how, forFidget] of cases) {
      const r = turnRig({ judge: { ...JUST_TEXT, for_fidget: forFidget }, writes: [{ words: ['Nothing to send.'] }] });
      await new Turn(r.deps, how).final('Just text Anna.');
      expect(r.writer.jobs[0], what).toMatchObject({ kind: 'tell' });
      expect(r.writer.jobs[0], what).not.toHaveProperty('overheard');
    }
  });

  it('its writer is told so after the talk, and only then', () => {
    const job: WriteJob = { kind: 'tell', said: 'Just text Anna.', to: 'Anna Virtanen', network: 'whatsapp', chat: [], talk: [{ who: 'other', text: 'Who should I ask about the party?' }] };
    const told = userFor({ ...job, overheard: true }, 'UTC');
    expect(told).toContain('This line was overheard: nobody said your name. When it gives no words to pass on and answers what someone with the wearer just asked or said');
    expect(told).toContain('it was said to them, not to you: reply exactly Skip.');
    expect(told.indexOf('Who should I ask about the party?')).toBeLessThan(told.indexOf('This line was overheard'));
    expect(userFor(job, 'UTC')).not.toContain('overheard');
    expect(told).not.toMatch(/\bAI\b|\u2014/u);
  });

  it('the writer reads its Skip. as skipped, and "Nothing to send." as before', async () => {
    const job: WriteJob = { kind: 'tell', said: 'Just text Anna.', to: 'Anna Virtanen', network: 'whatsapp', chat: [], overheard: true };
    for (const [text, why] of [['answers: none\nSkip.', 'skipped'], ['answers: none\nNothing to send.', 'empty']] as const) {
      const writer = createWriter({ client: claudeStreams([wrote(text)]), zone: 'UTC', hedgeMs: 0 });
      expect(await writer.write(job, () => {}), text).toEqual({ ok: false, why });
    }
  });
});

// ---- a new message said while a draft waits ----

/** A writer whose confirm answers only once released; every other job writes its words at once. It keeps each job's signal. */
function confirmHeld(word: string, words: string[]) {
  const jobs: WriteJob[] = [];
  const signals: (AbortSignal | undefined)[] = [];
  let open: () => void = () => {};
  const gate = new Promise<void>((resolve) => { open = resolve; });
  const writer: Writer = {
    async write(job, onWords, signal) {
      jobs.push(job);
      signals.push(signal);
      if (job.kind === 'confirm') {
        await gate;
        return { ok: true, text: word };
      }
      for (const w of words) onWords(w);
      return { ok: true, text: words.at(-1)! };
    },
  };
  return { writer, jobs, signals, release: () => open() };
}

/** "Ask Mia if she can feed the cat tonight." beside Anna's draft, as the judge reads it: one more message, over the send screen. */
const CAT: JevScript['judge'] = { for_fidget: 0.95, verb: 'tell', person: 's_mia', sends: 0.49, drops: 0.05, edits: 0.1, new_message: 0.97 };
const CAT_LINE = 'Ask Mia if she can feed the cat tonight.';

/** Anna's draft "I'm at the pharmacy." waits, written whole, and may be sent or dropped by voice. */
async function annaWaits(): Promise<() => Around> {
  const anna = await samplePerson('s_anna');
  return () => ({ talk: [], talk90: [], shows: 'draft', spokeAgoMs: 4_000, hushed: false, busy: true, before: null, incoming: null, draft: { person: anna, text: "I'm at the pharmacy." }, sendable: true });
}

describe('a new message beside a waiting draft is written beside confirm, and held until it answers', () => {
  async function play(word: string, over: Partial<Around> = {}) {
    const { deps, events } = turnRig({ judge: CAT });
    const held = confirmHeld(word, ['Can you feed', 'Can you feed the cat tonight?']);
    const around = await annaWaits();
    const turn = new Turn({ ...deps, writer: held.writer }, start({ around: () => ({ ...around(), ...over }) }));
    let end: unknown = null;
    void turn.final(CAT_LINE).then((e) => { end = e; });
    for (let i = 0; i < 50 && held.jobs.length < 2; i += 1) await flush();
    return { events, held, turn, end: () => end };
  }

  it('its writer starts before confirm answers, and nothing of it goes out until then; on Leave. the card comes whole, in order', async () => {
    const p = await play('Leave.');
    expect(p.held.jobs.map((j) => j.kind)).toEqual(['confirm', 'tell']);
    await flush();
    expect(p.events).toEqual([]);
    expect(p.end()).toBeNull();
    p.held.release();
    await flush();
    expect(kinds(p.events)).toEqual(['catch', 'heard', 'person', 'words', 'words', 'draft']);
    expect(p.events.at(-1)).toMatchObject({ t: 'draft', person: { chat: 's_mia' }, text: 'Can you feed the cat tonight?' });
    expect(p.end()).toMatchObject({ kind: 'draft', person: { chat: 's_mia' } });
  });

  for (const [word, kind] of [['Send.', { kind: 'sendit' }], ['Drop.', { kind: 'command', command: 'scratch' }], ['Ask.', { kind: 'unsure' }]] as const) {
    it(`on ${word} the line does that, its new message is stopped and none of it ever goes out`, async () => {
      const p = await play(word);
      p.held.release();
      await flush();
      expect(p.end()).toEqual(kind);
      expect(p.events).toEqual([]);
      expect(p.held.signals[1]?.aborted).toBe(true);
    });
  }

  it('confirm\'s Send. with sending by voice off, or its Change., lets the new message out: the judge read one more message', async () => {
    for (const [word, over] of [['Send.', { sendable: false }], ['Change.', {}]] as const) {
      const p = await play(word, over);
      p.held.release();
      await flush();
      expect(p.end(), word).toMatchObject({ kind: 'draft', person: { chat: 's_mia' } });
      expect(kinds(p.events).at(-1), word).toBe('draft');
    }
  });

  it('a line under the new message\'s bar is not worked on before confirm has answered', async () => {
    const { deps, events } = turnRig({ judge: { ...CAT, new_message: 0.2 } });
    const held = confirmHeld('Leave.', ['Can you feed the cat tonight?']);
    const turn = new Turn({ ...deps, writer: held.writer }, start({ around: await annaWaits() }));
    const done = turn.final(CAT_LINE);
    for (let i = 0; i < 10; i += 1) await flush();
    expect(held.jobs.map((j) => j.kind)).toEqual(['confirm']);
    held.release();
    await done;
    expect(events).toEqual([]);
  });
});

describe('a new message beside a waiting draft, in a session', () => {
  async function annaDraft(confirm: string) {
    const s = await sample({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_anna' }, lines: [{ words: ["answers: none\nI'm at the pharmacy."] }, { words: ['answers: none\nCan you feed the cat tonight?'] }, { words: ['answers: none\nI found your scarf.'] }], confirm });
    await s.session.onText(say("Tell Anna I'm at the pharmacy."));
    const d = drafts(s.events)[0];
    await s.clock.advance(4_000);
    return { ...s, d };
  }

  it('Leave.: the new message to Mia takes the lens and Anna\'s draft waits behind it, not to be sent meanwhile', async () => {
    const s = await annaDraft('Leave.');
    s.script.judge = CAT;
    await s.session.onText(heard(CAT_LINE));
    await flush();
    expect(drafts(s.events).at(-1)).toMatchObject({ person: { chat: 's_mia' }, text: 'Can you feed the cat tonight?' });
    await s.session.onText(send(s.d.id));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    expect(s.sends).toEqual([]);
  });

  it('"Send it, and ask Mia ..." still sends Anna\'s draft, and nothing of the message to Mia comes', async () => {
    const s = await annaDraft('Send.');
    s.script.judge = { ...CAT, sends: 0.7, new_message: 0.82 };
    const mark = s.events.length;
    await s.session.onText(heard(`Send it, and ${CAT_LINE.toLowerCase()}`));
    await flush();
    expect(s.events.slice(mark)).toEqual([{ t: 'sendit', id: s.d.id }]);
    await s.session.onText(send(s.d.id));
    expect(s.sends).toEqual([{ chat: 's_anna', text: "I'm at the pharmacy.", key: s.d.id }]);
  });

  it('"Scrap that and text Leo ..." still drops Anna\'s draft, and nothing of the message to Leo comes', async () => {
    const s = await annaDraft('Drop.');
    s.script.judge = { for_fidget: 0.9, verb: 'tell', person: 's_leo', sends: 0.1, drops: 0.6, edits: 0.1, new_message: 0.75 };
    const mark = s.events.length;
    await s.session.onText(heard('Scrap that and text Leo that I found his scarf.'));
    await flush();
    expect(s.events.slice(mark)).toEqual([{ t: 'dismiss', why: 'scratched' }]);
    await s.session.onText(send(s.d.id));
    expect(s.sends).toEqual([]);
  });
});

// ---- a change written twice: what one try looked up is its own ----

const VENUE = 'The venue is the old boathouse on Rantatie, doors at seven';
const WITH_VENUE = "I'm running ten minutes late, the party is at the boathouse on Rantatie.";

describe('a draft written again: a try thrown away leaves nothing to the next, or to the old draft', () => {
  it('the second try, which did not look, carries none of the first try\'s look', async () => {
    const r = turnRig({
      judge: { for_fidget: 0.9, verb: 'tell', person: 's_mia', edits: 0.9 }, scan: { [VENUE]: 0.9 },
      rewritten: { [WITH_VENUE]: 0.1, "I'm running ten minutes late.": 0.9 },
      writes: [
        { words: [WITH_VENUE], steps: [{ look: ['Sophia Lind', 'Where is the party?'] }, { head: ['uses', 'L2'] }] },
        { words: ["I'm running ten minutes late."] },
      ],
    });
    const mia = await samplePerson('s_mia');
    const around = (): Around => ({ talk: [], shows: 'draft', spokeAgoMs: 1_000, hushed: false, busy: true, before: null, incoming: null, draft: { person: mia, text: "I'm running late." } });
    const end = await new Turn(r.deps, start({ around })).final('Make it ten minutes late, and tell her where the party is.');
    expect(end).toMatchObject({ kind: 'draft', text: "I'm running ten minutes late." });
    expect(r.events.at(-1)).toMatchObject({ t: 'draft', text: "I'm running ten minutes late." });
    expect(r.events.at(-1)).not.toHaveProperty('uses');
  });

  it('both tries refused: the old draft comes back as it was first shown, with nothing from the look its words never used', async () => {
    let changes = 0;
    const anthropic = claudeStreams((params): ClaudeScript => {
      if (params.system === systemFor('confirm')) return wrote('Change.');
      if (params.system !== systemFor('tell')) return wrote('Skip.');
      const messages = params.messages as { role: string; content: unknown }[];
      if (!JSON.stringify(messages[0]).includes('The message waiting to be sent')) return wrote("answers: none\nI'm running late.");
      if (messages.length === 1) {
        changes += 1;
        return { steps: [{ text: 'answers: none\n' }, { tool: { id: `tu${changes}`, input: { name: 'Sophia Lind', what: 'Where is the party?' } } }] };
      }
      return wrote(`uses: L2\n${WITH_VENUE}`);
    });
    const s = await sample({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, scan: { [VENUE]: 0.9 }, rewritten: { [WITH_VENUE]: 0.1 }, anthropic });
    await s.session.onText(say("Tell Mia I'm running late."));
    const first = drafts(s.events)[0];
    expect(first).toMatchObject({ text: "I'm running late." });
    expect(first).not.toHaveProperty('uses');
    s.script.judge = { for_fidget: 0.9, verb: 'tell', person: 's_mia', edits: 0.9, new_message: 0.1 };
    await s.session.onText(say('Make it ten minutes late, and tell her where the party is.'));
    await flush();
    expect(changes).toBe(2);
    const back = drafts(s.events).at(-1)!;
    expect(back).toMatchObject({ id: first.id, text: "I'm running late." });
    expect(back).not.toHaveProperty('uses');
  });
});

// ---- a second request puts the draft away, and it comes back ----

const LATE = "I'm late.";
const MEET = 'By the station clock, today at 17:40.';
/** The answer's time on the lens, as the session counts it: its time to read, and the second the lens takes to show it whole. */
const MEET_MS = readMs([MEET]) + 1_000;
const JONAS_ASK: JevScript['judge'] = { for_fidget: 0.98, verb: 'ask', person: 's_jonas', sends: 0.05, drops: 0.05, edits: 0.05 };

/** A session with "I'm late." to Mia waiting, then "What time did Jonas say to meet?" typed `after` ms later and answered. */
async function askedAway(after = 3_000, over: Parameters<typeof sample>[0] = {}) {
  const s = await sample({
    judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, scan: { 'Meet by the station clock at 17:40': 0.95 },
    lines: [{ words: [`answers: 10\n${LATE}`] }, { words: [`from: 1\n${MEET}`] }], ...over,
  });
  await s.session.onText(say("Tell Mia I'm late."));
  const d = drafts(s.events)[0];
  await s.clock.advance(after);
  s.script.judge = JONAS_ASK;
  const mark = s.events.length;
  await s.session.onText(say('What time did Jonas say to meet?'));
  await flush();
  expect(s.events.slice(mark).at(-1)).toMatchObject({ t: 'answer', text: MEET });
  return { ...s, d, mark };
}

describe('a second request puts the waiting draft away: it comes back once the answer has had its time to read', () => {
  it('nothing while the answer is up; then the same draft, as first shown, for the rest of its minute, and a tap sends it', async () => {
    const s = await askedAway();
    await s.clock.advance(MEET_MS - 1);
    expect(drafts(s.events.slice(s.mark))).toEqual([]);
    await s.clock.advance(1);
    const back = drafts(s.events.slice(s.mark));
    expect(back).toEqual([{ ...s.d, age: 3_000 + MEET_MS }]);
    await s.session.onText(send(s.d.id));
    expect(s.sends).toEqual([{ chat: 's_mia', text: LATE, key: s.d.id }]);
  });

  it('for the rest of its minute only: once its first minute is over a send is refused, and put away past it, it never comes back', async () => {
    const late = await askedAway(3_000);
    await late.clock.advance(MEET_MS);
    await late.clock.advance(DRAFT_LIFE_MS - 3_000 - MEET_MS);
    await late.session.onText(send(late.d.id));
    expect(late.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    expect(late.sends).toEqual([]);

    const gone = await askedAway(DRAFT_LIFE_MS - MEET_MS + 1_000);
    await gone.clock.advance(MEET_MS + 5_000);
    expect(drafts(gone.events.slice(gone.mark))).toEqual([]);
  });

  it('a card kept longer keeps it away longer', async () => {
    const s = await askedAway();
    await s.clock.advance(MEET_MS - 2_000);
    await s.session.onText('{"t":"keep"}');
    await s.clock.advance(MEET_MS - 1);
    expect(drafts(s.events.slice(s.mark))).toEqual([]);
    await s.clock.advance(1);
    expect(drafts(s.events.slice(s.mark))).toHaveLength(1);
  });

  it('a scratch while it is away, or going off the record from the menu, lets it go: it never comes back', async () => {
    const scratched = await askedAway();
    scratched.script.judge = { for_fidget: 0.97, verb: 'scratch', person: 'none' };
    await scratched.session.onText(say('Scratch that.'));
    await scratched.clock.advance(MEET_MS + 5_000);
    expect(drafts(scratched.events.slice(scratched.mark))).toEqual([]);

    const off = await askedAway();
    await off.session.onText('{"t":"record","off":true}');
    await off.session.onText('{"t":"record","off":false}');
    await off.clock.advance(MEET_MS + 5_000);
    expect(drafts(off.events.slice(off.mark))).toEqual([]);
  });

  it('the wearer closing the question\'s card while it is written brings the draft back once the lens has said so', async () => {
    const anthropic = fakeAnthropic([{ words: [`answers: 10\n${LATE}`] }, { words: [`from: 1\n${MEET}`], hold: true }]);
    const s = await sample({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, scan: { 'Meet by the station clock at 17:40': 0.95 }, anthropic });
    await s.session.onText(say("Tell Mia I'm late."));
    const d = drafts(s.events)[0];
    s.script.judge = JONAS_ASK;
    const mark = s.events.length;
    void s.session.onText(say('What time did Jonas say to meet?'));
    for (let i = 0; i < 50 && anthropic.calls.length < 2; i += 1) await flush();
    expect(kinds(s.events.slice(mark))).toContain('catch');
    await s.session.onText('{"t":"drop"}');
    await s.clock.advance(LIFE_MS.gone - 1);
    expect(drafts(s.events.slice(mark))).toEqual([]);
    await s.clock.advance(1);
    expect(drafts(s.events.slice(mark))).toEqual([{ ...d, age: LIFE_MS.gone }]);
  });

  it('a new draft in its place puts it behind that draft: "Ask Mia ..." beside Anna\'s draft, and while Mia\'s waits, Anna\'s never comes back', async () => {
    const s = await sample({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_anna' }, lines: [{ words: ["answers: none\nI'm at the pharmacy."] }, { words: ['answers: none\nCan you feed the cat tonight?'] }], confirm: 'Leave.' });
    await s.session.onText(say("Tell Anna I'm at the pharmacy."));
    s.script.judge = CAT;
    const mark = s.events.length;
    await s.session.onText(heard(CAT_LINE));
    await flush();
    await s.clock.advance(DRAFT_LIFE_MS);
    expect(drafts(s.events.slice(mark)).map((d) => d.person.chat)).toEqual(['s_mia']);
  });

  it('a new message that comes while it is away waits until it is back, then goes on it as on any draft of hers', async () => {
    // The sample inbox's own new message from Mia comes 20 s after ready: while the answer to the question asked at 15 s is up.
    const all = HELLO.replace('"picked":[]', '"picked":"all"');
    const s = await askedAway(15_000, { hello: all });
    await s.clock.advance(MEET_MS - 1);
    expect(drafts(s.events.slice(s.mark))).toEqual([]);
    await s.clock.advance(1);
    // Back, the draft to Mia shows her message that came while it was away above it: the same draft shown again.
    const back = drafts(s.events.slice(s.mark));
    expect(back.map((d) => d.id)).toEqual([s.d.id, s.d.id]);
    expect(back[1].newer?.map((m) => m.text)).toEqual(['I got us the table by the window.']);
    await s.clock.advance(10_000);
    expect(kinds(s.events.slice(s.mark))).not.toContain('incoming');
    await s.session.onText(send(s.d.id));
    await s.clock.advance(LIFE_MS.sent + 1_000);
    expect(kinds(s.events.slice(s.mark))).not.toContain('incoming');
  });

  it('no new session is asked for while it is away', async () => {
    const s = await askedAway(3_000, { callBudget: 3 });
    await s.clock.advance(MEET_MS - 1);
    expect(kinds(s.events)).not.toContain('renew');
    await s.clock.advance(1);
    expect(drafts(s.events.slice(s.mark))).toHaveLength(1);
    expect(kinds(s.events)).not.toContain('renew');
  });

  it('a line that is not for him leaves it be, and its own line after it is what brings it back', async () => {
    const s = await askedAway();
    s.script.judge = { for_fidget: 0.1, verb: 'none', person: 'none' };
    await s.session.onText(heard('Anyway, the weather is lovely today.'));
    await s.clock.advance(MEET_MS);
    expect(drafts(s.events.slice(s.mark))).toEqual([{ ...s.d, age: 3_000 + MEET_MS }]);
  });
});

// ---- the words so far, while a draft waits ----

describe('a half-said line that names someone, while the draft that waits may be sent or dropped by voice', () => {
  it('shows no early card: the whole line is read for what it does with the draft first, and "Send it to Anna instead." goes to Anna', async () => {
    const { deps, events } = turnRig({ partial: { for_fidget: 0.95, person: 's_anna' }, judge: TO_ANNA, writes: [{ words: ['Redirect.'] }, { words: [OLD] }] });
    const turn = new Turn(deps, start({ around: await waitsFor() }));
    turn.partial('Send it to Anna');
    await flush();
    expect(events).toEqual([]);
    const end = await turn.final('Send it to Anna instead.');
    expect(end).toMatchObject({ kind: 'draft', person: { chat: 's_anna' }, text: OLD });
  });

  it('with no draft waiting, the card still comes early, as before', async () => {
    const { deps, events } = turnRig({ partial: { for_fidget: 0.95, person: 's_anna' }, judge: { for_fidget: 0.97, verb: 'tell', person: 's_anna' }, writes: [{ words: ['On my way.'] }] });
    const turn = new Turn(deps, start({ around: (): Around => ({ talk: [], shows: 'nothing', spokeAgoMs: null, hushed: false, busy: false, before: null, incoming: null }) }));
    turn.partial('Tell Anna I am');
    await flush();
    expect(kinds(events)).toEqual(['catch', 'person']);
    await turn.final('Tell Anna I am on my way.');
  });
});

// ---- a send said while confirm still reads the line before it ----

/**
 * An Anthropic client whose confirm answers by the line it reads, held until release() when the answer says so (release(line): only
 * that line's); every other request writes the given lines in order, as fakeAnthropic does. confirmed: the lines confirm was asked
 * about, in order.
 */
function confirmsByLine(lines: { words: string[] }[], answer: (line: string) => { word: string; hold?: boolean }) {
  const inner = fakeAnthropic(lines);
  const confirmed: string[] = [];
  let waiting: { line: string; go: () => void }[] = [];
  const anthropic: AnthropicLike = {
    beta: {
      messages: {
        stream(params, options): StreamLike {
          if (params.system !== systemFor('confirm')) return inner.beta.messages.stream(params, options);
          const user = String((params.messages as { content: unknown }[])[0]?.content ?? '');
          const line = /The line the wearer just said: «([^»]*)»/u.exec(user)?.[1] ?? '';
          confirmed.push(line);
          const a = answer(line);
          return {
            async *[Symbol.asyncIterator]() {
              if (a.hold) await new Promise<void>((resolve) => waiting.push({ line, go: resolve }));
              yield { type: 'content_block_delta', delta: { type: 'text_delta', text: a.word } };
            },
            finalMessage: async () => ({ stop_reason: 'end_turn' }),
          };
        },
      },
    },
  };
  const release = (line?: string) => {
    const now = waiting.filter((w) => line === undefined || w.line === line);
    waiting = waiting.filter((w) => !now.includes(w));
    now.forEach((w) => w.go());
  };
  return { anthropic, confirmed, release };
}

const REMARK = 'Yeah, the traffic is terrible today.';
const SEND_IT = 'Okay, send it.';
/** A remark beside the draft to Mia, as the judge read it live: over the send's screen, under the change's, and no new message. */
const REMARK_READ: JevScript['judge'] = { for_fidget: 0.42, verb: 'tell', person: 'none', sends: 0.42, drops: 0.01, edits: 0.19, new_message: 0.05 };
const SEND_READ: JevScript['judge'] = { for_fidget: 0.95, verb: 'tell', person: 'none', sends: 0.97, drops: 0.02, edits: 0.03, new_message: 0.02 };

describe('a send said while confirm still reads the line before it', () => {
  /** The draft to Mia waits; `first` is heard with its confirm held, then "Okay, send it." while it is held (confirm says Send. to it). */
  async function sendAfter(first: string, read: JevScript['judge'], word: string, lines: { words: string[] }[] = [{ words: [`answers: 10\n${OLD}`] }]) {
    const c = confirmsByLine(lines, (line) => (line === first ? { word, hold: true } : { word: 'Send.' }));
    const s = await withDraft({ anthropic: c.anthropic });
    await s.clock.advance(4_000);
    s.script.judge = read;
    const mark = s.events.length;
    void s.session.onText(heard(first));
    for (let i = 0; i < 50 && c.confirmed.length < 1; i += 1) await flush();
    expect(c.confirmed).toEqual([first]);
    s.script.judge = SEND_READ;
    void s.session.onText(heard(SEND_IT));
    for (let i = 0; i < 50 && c.confirmed.length < 2; i += 1) await flush();
    await flush();
    return { ...s, c, mark };
  }

  it('after a remark, the send line is still read for a send, and its send goes once confirm has left the remark be', async () => {
    const s = await sendAfter(REMARK, REMARK_READ, 'Leave.');
    expect(s.c.confirmed).toEqual([REMARK, SEND_IT]);
    expect(kinds(s.events.slice(s.mark))).not.toContain('sendit');
    s.c.release();
    await flush();
    expect(s.events.slice(s.mark)).toEqual([{ t: 'sendit', id: s.d.id }]);
    await s.session.onText(send(s.d.id));
    expect(s.sends).toEqual([{ chat: 's_mia', text: OLD, key: s.d.id }]);
  });

  it('after "Make it twenty.", whose confirm then says Change., nothing is sent: the draft is written again, and the old one can no longer be sent', async () => {
    const s = await sendAfter('Make it twenty.', TWENTY, 'Change.', [{ words: [`answers: 10\n${OLD}`] }, { words: ["answers: 10\nI'm twenty minutes late."] }]);
    s.c.release();
    await flush();
    const after = s.events.slice(s.mark);
    expect(kinds(after)).not.toContain('sendit');
    expect(drafts(after).at(-1)).toMatchObject({ text: "I'm twenty minutes late.", person: { chat: 's_mia' } });
    await s.session.onText(send(s.d.id));
    expect(s.sends).toEqual([]);
  });

  it('"Okay, send it." whose confirm answers first waits for a "Make it twenty." said after it, and then sends nothing', async () => {
    const c = confirmsByLine([{ words: [`answers: 10\n${OLD}`] }, { words: ["answers: 10\nI'm twenty minutes late."] }], (line) => (line === SEND_IT ? { word: 'Send.', hold: true } : { word: 'Change.', hold: true }));
    const s = await withDraft({ anthropic: c.anthropic });
    await s.clock.advance(4_000);
    s.script.judge = SEND_READ;
    const mark = s.events.length;
    void s.session.onText(heard(SEND_IT));
    for (let i = 0; i < 50 && c.confirmed.length < 1; i += 1) await flush();
    s.script.judge = TWENTY;
    void s.session.onText(heard('Make it twenty.'));
    for (let i = 0; i < 50 && c.confirmed.length < 2; i += 1) await flush();
    expect(c.confirmed).toEqual([SEND_IT, 'Make it twenty.']);
    c.release(SEND_IT);
    await flush();
    expect(kinds(s.events.slice(mark))).not.toContain('sendit');
    c.release('Make it twenty.');
    await flush();
    const after = s.events.slice(mark);
    expect(kinds(after)).not.toContain('sendit');
    expect(drafts(after).at(-1)).toMatchObject({ text: "I'm twenty minutes late.", person: { chat: 's_mia' } });
  });
});

// ---- a change that comes to nothing: his suggestion, a draft past its minute, and `other` ----

const SUGGESTION = 'Perfect, thank you! Stuck in traffic, twenty minutes at least.';
/** A typed line the judge reads surely as a change to the draft that waits, and as nothing else. */
const SHORTER: JevScript['judge'] = { for_fidget: 0.9, verb: 'tell', person: 'none', edits: 0.9, sends: 0.05, drops: 0.05, new_message: 0.05 };

/** The writer's client, with a promise read in a message always skipped, so the lines go to the jobs a test is about. */
function skippingPledges(inner: AnthropicLike): AnthropicLike {
  const skip: StreamLike = {
    async *[Symbol.asyncIterator]() { yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Skip.' } }; },
    finalMessage: async () => ({ stop_reason: 'end_turn' }),
  };
  return { beta: { messages: { stream: (params, options) => (params.system === systemFor('pledge') ? skip : inner.beta.messages.stream(params, options)) } } };
}

/** Mia's new message (the sample inbox's own, 20 s after ready) comes with his suggestion for it, which waits; `lines` come after it. */
async function suggested(lines: { words: string[]; hold?: boolean }[], script: JevScript) {
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const fake = fakeAnthropic([{ words: [`answers: none\n${SUGGESTION}`] }, ...lines], () => 'Change.');
  let inbox: RecordingInbox | null = null;
  let n = 0;
  const deps: SessionDeps = {
    anthropic: skippingPledges(fake), jevKey: 'jk_test', fetch: jevFetch(script), emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 1000, hedgeMs: 60_000, earlyCatch: false, jevAllowed: async () => true, suggestOnArrival: true,
    makeInbox: () => { inbox = recordingInbox(clock.now); return inbox; },
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
  };
  const session = new Session(deps);
  await session.onText(HELLO.replace('"picked":[]', '"picked":["s_mia"]'));
  await clock.advance(20_000);
  const suggestion = drafts(events)[0];
  expect(suggestion).toMatchObject({ text: SUGGESTION, arrived: true, person: { chat: 's_mia' } });
  return { session, events, clock, fake, suggestion, get sends() { return inbox?.sends ?? []; } };
}

describe('a change that comes to nothing, with nothing put away for it before', () => {
  it('his suggestion for a new message, written again and refused twice, comes back as it was, as a draft of its own, and a tap sends it', async () => {
    const script: JevScript = { judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, rewritten: { 'Make it shorter.': 0.05 } };
    const s = await suggested([{ words: ['Make it shorter.'] }, { words: ['Make it shorter.'] }], script);
    await s.clock.advance(5_000);
    script.judge = SHORTER;
    const mark = s.events.length;
    await s.session.onText(say('Make it shorter.'));
    await flush();
    const after = s.events.slice(mark);
    expect(kinds(after)).toEqual(['catch', 'heard', 'person', 'step', 'draft']);
    const { arrived: _arrived, ...plain } = s.suggestion;
    expect(after.at(-1)).toEqual({ ...plain, age: 5_000 });
    await s.session.onText(send(s.suggestion.id));
    expect(s.sends).toEqual([{ chat: 's_mia', text: SUGGESTION, key: s.suggestion.id }]);
  });

  it('put away for the line that writes it again, his suggestion goes when another line takes over meanwhile, and never comes back', async () => {
    const script: JevScript = { judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, scan: { 'Meet by the station clock at 17:40': 0.95 } };
    const s = await suggested([{ words: ['Make it shorter.'], hold: true }, { words: [`from: 1\n${MEET}`] }], script);
    script.judge = SHORTER;
    const mark = s.events.length;
    void s.session.onText(say('Make it shorter.'));
    // His suggestion, confirm, then the change's writer, held.
    for (let i = 0; i < 50 && s.fake.calls.length < 3; i += 1) await flush();
    expect(s.fake.calls.map((p) => p.system)).toEqual([systemFor('reply'), systemFor('confirm'), systemFor('tell')]);
    script.judge = JONAS_ASK;
    await s.session.onText(say('What time did Jonas say to meet?'));
    await flush();
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: MEET });
    await s.clock.advance(MEET_MS + 5_000);
    expect(drafts(s.events.slice(mark))).toEqual([]);
  });

  it('past its minute while the change was written, nothing comes back: the card the line put up closes, and the lens says once that it was not sent', async () => {
    const fake = fakeAnthropic([{ words: [`answers: 10\n${OLD}`] }, { words: ['Make it twenty.'], hold: true }, { words: ['Make it twenty.'] }], () => 'Change.');
    const s = await withDraft({ anthropic: fake, rewritten: { 'Make it twenty.': 0.05 }, slowWriter: true });
    s.script.judge = { ...TWENTY, for_fidget: 0.4 };
    const mark = s.events.length;
    void s.session.onText(say('Make it twenty.'));
    for (let i = 0; i < 50 && fake.calls.length < 3; i += 1) await flush();
    expect(kinds(s.events.slice(mark))).toEqual(['catch', 'heard', 'person', 'step']);
    await s.clock.advance(DRAFT_LIFE_MS);
    fake.release();
    await flush();
    expect(s.events.slice(mark).slice(-2)).toEqual([{ t: 'dismiss', why: 'not_for_fidget' }, { t: 'lapsed', id: s.d.id, person: s.d.person, text: OLD }]);
    expect(drafts(s.events.slice(mark))).toEqual([]);
  });

  it('"other" on a changed draft, with the change for the next person refused: the changed draft waits again, shown as it was', async () => {
    const fake = fakeAnthropic([
      { words: ["answers: none\nI'll be there at six."] }, { words: ["answers: none\nI'll be there at seven."] }, { words: ['Seven.'] }, { words: ['Seven.'] },
    ], () => 'Change.');
    const s = await sample({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_sophia' }, rewritten: { 'Seven.': 0.05 }, anthropic: fake });
    await s.session.onText(say("Tell Sophia I'll be there at six."));
    s.script.judge = { ...SHORTER, person: 's_sophia' };
    await s.session.onText(say('Tell Sofia seven, not six.'));
    const changed = drafts(s.events).at(-1)!;
    expect(changed).toMatchObject({ text: "I'll be there at seven.", person: { chat: 's_sophia', others: 1 } });
    await s.clock.advance(3_000);
    const mark = s.events.length;
    await s.session.onText('{"t":"other"}');
    await flush();
    const after = s.events.slice(mark);
    expect(after).toContainEqual(expect.objectContaining({ t: 'person', person: expect.objectContaining({ chat: 's_sofia' }) }));
    expect(after.at(-1)).toEqual({ ...changed, age: 3_000 });
    await s.session.onText(send(changed.id));
    expect(s.sends).toEqual([{ chat: 's_sophia', text: "I'll be there at seven.", key: changed.id }]);
  });
});
